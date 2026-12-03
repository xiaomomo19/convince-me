// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Test } from "forge-std/Test.sol";
import { Vm } from "forge-std/Vm.sol";
import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { CaseFunding } from "../src/CaseFunding.sol";
import { CaseLedger } from "../src/CaseLedger.sol";
import { DrawReactive } from "../src/DrawReactive.sol";

/// @title 三条保护的专项测试（作业提交用）
/// @notice 按作业口径分组，每组都有「正常执行」和「应该被拦下」两个方向：
///         G1 只在该触发的时候触发（只认指定地址 / 指定事件 / 合理数据 / 指定调用者）
///         G2 同一件事不做两次（重复事件、重放回调、重复出资、重复结算）
///         G3 金额设上限（单笔 ≤ MAX_PAYOUT、累计 ≤ MAX_TOTAL_SETTLED、不许超募）
/// @dev    合约代码本身不改：保护已实现，这里只做可复现的证明。
///         与 ConvinceMe.t.sol 的 mock 同名会冲突，故这里用独立命名，完全自包含。

contract GuardrailSystem {
    ISystemContract.CallbackConfiguration_V_1_0[] public requests;
    uint256 public subCount;
    uint256 public unsubCount;

    function subscribe(uint256, address, uint256, uint256, uint256, uint256) external { subCount += 1; }
    function unsubscribe(uint256, address, uint256, uint256, uint256, uint256) external { unsubCount += 1; }
    function requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0 memory cfg) external { requests.push(cfg); }
    function debt(address) external pure returns (uint256) { return 0; }
    function requestCount() external view returns (uint256) { return requests.length; }
    function lastRequest() external view returns (ISystemContract.CallbackConfiguration_V_1_0 memory) {
        return requests[requests.length - 1];
    }
    receive() external payable {}
}

contract GuardrailProxy {
    function debt(address) external pure returns (uint256) { return 0; }
    receive() external payable {}
    function deliver(address recipient, address reactive, bytes memory payload)
        external returns (bool ok, bytes memory ret)
    {
        assembly { mstore(add(payload, 36), reactive) }
        (ok, ret) = recipient.call(payload);
    }
}

/// @dev 把 internal 的 _settleGuard 暴露出来，直接验证「单笔上限 / 累计上限」的边界
contract FundingHarness is CaseFunding {
    function probeSettle(uint256 amount_) external { _settleGuard(amount_); }
}

contract GuardrailsTest is Test {
    receive() external payable {}

    uint256 constant SEPOLIA = 11155111;
    uint256 constant CRON_TOPIC = 0x04463f7c1651e6b9774d7f85c85bb94654e3c46ca79b0c16fb16d4183307b687;
    address constant CRON_SOURCE = 0x0000000000000000000000000000000000fffFfF;
    address constant SYSTEM_ADDR = 0x8888888888888888888888888888888888888888;

    uint8 constant TIER_FULL = 2; // 0.0003 ETH
    string constant SUBJECT = "Dalian seawater oil spill";
    string constant REPORT_TEXT = "guardrails test report";

    uint256 fundedTopic = uint256(keccak256("Funded(uint256,bytes32,uint8,uint256,uint256)"));
    uint256 reportTopic = uint256(keccak256("ReportSubmitted(uint256,bytes32,address)"));
    uint256 shippedTopic = uint256(keccak256("Shipped(uint256,uint256)"));
    uint256 receivedTopic = uint256(keccak256("Received(uint256,uint256,bool)"));

    GuardrailSystem system;
    GuardrailProxy proxy;
    CaseFunding funding;
    DrawReactive reactive;
    CaseLedger ledger;
    FundingHarness harness;

    address labA = address(0xA1);
    address labB = address(0xB2);

    function setUp() public {
        GuardrailSystem impl = new GuardrailSystem();
        vm.etch(SYSTEM_ADDR, address(impl).code);
        system = GuardrailSystem(payable(SYSTEM_ADDR));
        proxy = new GuardrailProxy();

        funding = new CaseFunding();
        reactive = new DrawReactive{ value: 5 ether }(
            SEPOLIA, address(funding), fundedTopic,
            reportTopic, shippedTopic, receivedTopic, CRON_TOPIC, SEPOLIA
        );
        ledger = new CaseLedger{ value: 0.1 ether }(
            IPayable(payable(address(proxy))), address(reactive), address(funding)
        );
        funding.setLedger(address(ledger));
        reactive.setRecipient(address(ledger));
        reactive.setReportContract(address(ledger));
        harness = new FundingHarness();

        _register(labA);
        _register(labB);
        vm.roll(block.number + 101); // 名单快照延迟生效
    }

    // ---------- helper ----------

    function _register(address lab_) internal {
        uint256 stake = funding.MIN_STAKE();
        vm.deal(lab_, 1 ether);
        vm.prank(lab_);
        ledger.registerLab{ value: stake }(15);
    }

    /// @dev 纯本地算档位金额：不能调 funding.tierTarget()，外部调用会吃掉 vm.expectRevert
    function _targetOf(uint8 tier_) internal pure returns (uint256) {
        if (tier_ == 0) return 0.0001 ether;
        if (tier_ == 1) return 0.0002 ether;
        return 0.0003 ether;
    }

    function _fundedLog(uint256 caseId, uint8 tier, uint256 fundedAt, uint256 txHash)
        internal view returns (IReactive.LogRecord memory l)
    {
        l.chainId = SEPOLIA;
        l.contractAddress = address(funding);
        l.topic0 = fundedTopic;
        l.topic1 = caseId;
        l.topic2 = uint256(keccak256(bytes(SUBJECT)));
        l.topic3 = tier;
        // 真链布局：Funded 的 data = abi.encode(total, fundedAt)
        l.data = abi.encode(_targetOf(tier), fundedAt);
        l.txHash = txHash;
        l.opCode = 2;
    }

    /// @dev 模拟 Lasna 系统合约把日志投给 react()
    function _feed(IReactive.LogRecord memory l) internal {
        vm.prank(address(system));
        reactive.react(l);
    }

    function _deliverLast() internal {
        ISystemContract.CallbackConfiguration_V_1_0 memory r = system.lastRequest();
        (bool ok, ) = proxy.deliver(address(ledger), address(reactive), r.payload);
        require(ok, "callback failed");
    }

    /// @dev 正常执行一单：发起 → 凑满 → 抽签回调落地
    function _startCase(uint256 txHash, uint8 tier) internal returns (uint256 caseId) {
        caseId = funding.createCase(SUBJECT, tier);
        uint256 target = _targetOf(tier);
        vm.deal(address(this), target + 1 ether);
        funding.fund{ value: target }(caseId);
        _feed(_fundedLog(caseId, tier, block.timestamp, txHash));
        _deliverLast();
    }

    // ================================================================
    // G1 只在该触发的时候触发
    // 对应作业「比如价格低于某个数才卖、只认指定地址」：
    // 本项目没有价格，等价条件是「只认指定合约地址 + 指定 topic0 + 合理档位/时间 + 系统投递者」。
    // ================================================================

    /// 正常：地址、事件、档位、时间全对 → 建待办、发一次抽签回调、订 Cron
    function test_G1_allow_legitFundedEventIsProcessed() public {
        uint256 reqBefore = system.requestCount();
        uint256 caseId = _startCase(12345, TIER_FULL);

        assertEq(system.requestCount(), reqBefore + 1, "exactly one callback");
        assertGt(reactive.watchDeadline(caseId), 0, "watch registered");
        assertEq(reactive.watchPhase(caseId), reactive.PHASE_SHIPPING());
        assertEq(reactive.activeCases(), 1);
        assertTrue(reactive.cronSubscribed(), "cron subscribed on real event");
        assertEq(ledger.drawnCount(), 1, "drawn once");
    }

    /// 拦截：topic0 对，但日志来自陌生合约地址（伪造事件）→ 完全不响应
    function test_G1_block_sameTopicButForeignContract() public {
        IReactive.LogRecord memory l = _fundedLog(1, TIER_FULL, block.timestamp, 1);
        l.contractAddress = address(0xDEAD);
        uint256 reqBefore = system.requestCount();
        uint256 subsBefore = system.subCount();

        _feed(l);

        assertEq(reactive.watchDeadline(1), 0, "no watch for spoofed emitter");
        assertEq(system.requestCount(), reqBefore, "no callback");
        assertEq(system.subCount(), subsBefore, "no cron subscribed");
        assertEq(reactive.activeCases(), 0);
    }

    /// 拦截：地址对，但 topic0 不是订阅的那四类 → 过滤掉（不 revert，revert 照样收费）
    function test_G1_block_rightContractButWrongTopic() public {
        IReactive.LogRecord memory l = _fundedLog(1, TIER_FULL, block.timestamp, 1);
        l.topic0 = uint256(keccak256("SomethingElse(uint256)"));
        uint256 reqBefore = system.requestCount();

        _feed(l);

        assertEq(reactive.watchDeadline(1), 0);
        assertEq(system.requestCount(), reqBefore);
        assertEq(reactive.activeCases(), 0);
    }

    /// 拦截：不是 Lasna 系统合约来调 react()（onlySystem）
    function test_G1_block_nonSystemCallerCannotReact() public {
        vm.expectRevert();
        reactive.react(_fundedLog(1, TIER_FULL, block.timestamp, 1));
    }

    /// 拦截：时间明显不合理（未来两天）→ Skipped(badtime)，不建待办、不发回调
    /// 这条对应「条件不满足就不触发」，等价于「价格没到阈值就不卖」
    function test_G1_block_implausibleTimestampIsSkipped() public {
        IReactive.LogRecord memory l = _fundedLog(1, TIER_FULL, block.timestamp + 2 days, 1);
        uint256 reqBefore = system.requestCount();

        _feed(l);

        assertEq(reactive.watchDeadline(1), 0, "bad timestamp must not create watch");
        assertEq(system.requestCount(), reqBefore, "no callback on bad data");
        assertEq(reactive.activeCases(), 0);
    }

    /// 拦截：档位越界（>3）→ 静默丢弃
    function test_G1_block_illegalTierIsIgnored() public {
        IReactive.LogRecord memory l = _fundedLog(1, 9, block.timestamp, 1);
        uint256 reqBefore = system.requestCount();

        _feed(l);

        assertEq(reactive.watchDeadline(1), 0);
        assertEq(system.requestCount(), reqBefore);
    }

    /// 拦截：不是指定账本地址就想动钱（onlyLedger）→ 只认指定地址
    function test_G1_block_wrongCallerCannotMoveMoney() public {
        uint256 caseId = _startCase(1, TIER_FULL);
        vm.prank(address(0xBEEF));
        vm.expectRevert(CaseFunding.OnlyLedger.selector);
        funding.payout(caseId, labA);
    }

    // ================================================================
    // G2 同一件事不做两次
    // Reactive 侧：watchDeadline 去重；目标链侧：onDrawn 幂等；
    // 资金侧：funded / paid / refunded 三个一次性开关。
    // ================================================================

    /// 正常：第一次事件只执行一次
    function test_G2_allow_firstEventExecutesOnce() public {
        uint256 caseId = _startCase(1, TIER_FULL);
        assertEq(system.requestCount(), 1);
        assertEq(reactive.watchList().length, 1);
        assertEq(reactive.activeCases(), 1);
        assertEq(ledger.drawnCount(), 1);
        assertGt(reactive.watchDeadline(caseId), 0);
    }

    /// 拦截：同一个 caseId 的 Funded 事件来两次（连 txHash 都换了）→ 第二次只 Skipped(dup)
    function test_G2_block_duplicateFundedEventDoesNotExecuteTwice() public {
        uint256 caseId = _startCase(1, TIER_FULL);
        uint256 reqBefore = system.requestCount();
        uint256 subsBefore = system.subCount();

        _feed(_fundedLog(caseId, TIER_FULL, block.timestamp, 999));

        assertEq(system.requestCount(), reqBefore, "no second callback");
        assertEq(system.subCount(), subsBefore, "no second cron subscription");
        assertEq(reactive.watchList().length, 1, "watch list not duplicated");
        assertEq(reactive.activeCases(), 1);
        assertEq(ledger.drawnCount(), 1);
    }

    /// 拦截：同一条抽签回调在目标链重放 → 账本幂等，不重复抽签、不重复动钱
    function test_G2_block_replayedDrawCallbackDoesNotDoubleCount() public {
        _startCase(1, TIER_FULL);
        uint256 drawnBefore = ledger.drawnCount();
        uint256 settledBefore = funding.totalSettled();

        ISystemContract.CallbackConfiguration_V_1_0 memory r = system.lastRequest();
        (bool ok, ) = proxy.deliver(address(ledger), address(reactive), r.payload);

        assertTrue(ok, "replay itself must not revert");
        assertEq(ledger.drawnCount(), drawnBefore, "still one draw");
        assertEq(funding.totalSettled(), settledBefore, "no money moved twice");
    }

    /// 拦截：凑满档位后再出资 → CaseClosed，Funded 事件只发一次
    function test_G2_block_fundAfterTargetRejected() public {
        uint256 caseId = funding.createCase(SUBJECT, TIER_FULL);
        vm.deal(address(this), 1 ether);
        vm.recordLogs();
        funding.fund{ value: _targetOf(TIER_FULL) }(caseId);

        Vm.Log[] memory logs = vm.getRecordedLogs();
        uint256 fundedEvents;
        for (uint256 i; i < logs.length; i++) {
            if (logs[i].topics[0] == bytes32(fundedTopic)) fundedEvents += 1;
        }
        assertEq(fundedEvents, 1, "Funded emitted exactly once");

        vm.expectRevert(CaseFunding.CaseClosed.selector);
        funding.fund{ value: 1 wei }(caseId);
    }

    /// 拦截：打款成功后再次打款 → AlreadyPaid
    function test_G2_block_doublePayoutRejected() public {
        uint256 caseId = _startCase(1, TIER_FULL);
        vm.startPrank(address(ledger));
        funding.payout(caseId, labA);
        vm.expectRevert(CaseFunding.AlreadyPaid.selector);
        funding.payout(caseId, labA);
        vm.stopPrank();
    }

    /// 拦截：退款成功后再次退款 → AlreadyRefunded
    function test_G2_block_doubleRefundRejected() public {
        uint256 caseId = _startCase(2, TIER_FULL);
        vm.startPrank(address(ledger));
        funding.refundTimeout(caseId, address(0));
        vm.expectRevert(CaseFunding.AlreadyRefunded.selector);
        funding.refundTimeout(caseId, address(0));
        vm.stopPrank();
    }

    // ================================================================
    // G3 金额设上限
    // 单笔 ≤ MAX_PAYOUT(0.0006)、累计 ≤ MAX_TOTAL_SETTLED(0.01)、出资不许超募。
    // ================================================================

    /// 正常：一次真实结算在两道上限之内，正常记账
    function test_G3_allow_settlementWithinCapsSucceeds() public {
        uint256 caseId = _startCase(1, TIER_FULL);
        uint256 expected = _targetOf(TIER_FULL);

        vm.prank(address(ledger));
        funding.payout(caseId, labA);

        assertTrue(funding.getCase(caseId).paid);
        assertEq(funding.totalSettled(), expected);
        assertLe(expected, funding.MAX_PAYOUT(), "within single cap");
        assertLe(funding.totalSettled(), funding.MAX_TOTAL_SETTLED(), "within cumulative cap");
    }

    /// 拦截：单笔结算金额超过 MAX_PAYOUT → PayoutCapExceeded
    function test_G3_block_singleSettlementAboveCap() public {
        uint256 cap = funding.MAX_PAYOUT();
        vm.expectRevert(CaseFunding.PayoutCapExceeded.selector);
        harness.probeSettle(cap + 1);
        assertEq(harness.totalSettled(), 0, "reverted call must not record");
    }

    /// 拦截：累计结算逼近上限后，下一笔越界 → SettlementCapExceeded
    function test_G3_block_cumulativeCapStopsFurtherSettlement() public {
        uint256 cap = funding.MAX_PAYOUT();
        uint256 total = funding.MAX_TOTAL_SETTLED();
        uint256 rounds = total / cap; // 0.01 / 0.0006 = 16 笔

        for (uint256 i; i < rounds; i++) harness.probeSettle(cap);
        assertEq(harness.totalSettled(), rounds * cap);
        assertLe(harness.totalSettled(), total);

        vm.expectRevert(CaseFunding.SettlementCapExceeded.selector);
        harness.probeSettle(cap);
        assertEq(harness.totalSettled(), rounds * cap, "state unchanged after revert");
    }

    /// 拦截：单笔出资超过档位缺口（超募）→ OverFund
    function test_G3_block_overFundRejected() public {
        uint256 caseId = funding.createCase(SUBJECT, TIER_FULL);
        vm.deal(address(this), 1 ether);
        uint256 target = _targetOf(TIER_FULL);

        vm.expectRevert(CaseFunding.OverFund.selector);
        funding.fund{ value: target + 1 }(caseId);
        assertEq(funding.getCase(caseId).raised, 0);
    }
}
