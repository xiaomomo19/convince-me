// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Test } from "forge-std/Test.sol";
import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { CaseFunding } from "../src/CaseFunding.sol";
import { DrawReactive } from "../src/DrawReactive.sol";
import { CaseLedger } from "../src/CaseLedger.sol";

/// @dev 本地模拟 Lasna 系统合约 0x8888…：记录订阅/退订的完整参数、存回调请求
contract MockSystem {
    struct Sub { uint256 chainId; address contract_; uint256 topic0; uint256 t1; uint256 t2; uint256 t3; }
    Sub[] public subs;
    Sub[] public unsubs;
    ISystemContract.CallbackConfiguration_V_1_0[] public requests;

    function subscribe(uint256 c, address a, uint256 t0, uint256 t1, uint256 t2, uint256 t3) external {
        subs.push(Sub(c, a, t0, t1, t2, t3));
    }
    function unsubscribe(uint256 c, address a, uint256 t0, uint256 t1, uint256 t2, uint256 t3) external {
        unsubs.push(Sub(c, a, t0, t1, t2, t3));
    }
    function requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0 memory cfg) external { requests.push(cfg); }
    function debt(address) external pure returns (uint256) { return 0; }
    function requestCount() external view returns (uint256) { return requests.length; }
    function subCount() external view returns (uint256) { return subs.length; }
    function unsubCount() external view returns (uint256) { return unsubs.length; }
    function lastRequest() external view returns (ISystemContract.CallbackConfiguration_V_1_0 memory) { return requests[requests.length - 1]; }
    receive() external payable {}
}

/// @dev 本地模拟目标链 Callback Proxy：把 payload 第一个 address 参数换成 reactive 地址再调用
contract MockProxy {
    function debt(address) external pure returns (uint256) { return 0; }
    receive() external payable {}
    function deliver(address recipient, address reactive, bytes memory payload) external returns (bool ok, bytes memory ret) {
        assembly { mstore(add(payload, 36), reactive) }
        (ok, ret) = recipient.call(payload);
    }
}

contract ConvinceMeTest is Test {
    receive() external payable {}

    uint256 constant SEPOLIA = 11155111;
    uint256 constant CRON_TOPIC = 0x04463f7c1651e6b9774d7f85c85bb94654e3c46ca79b0c16fb16d4183307b687;
    address constant CRON_SOURCE = 0x0000000000000000000000000000000000fffFfF;

    uint8 constant TIER_FULL = 2;   // 全项 0.0003 ETH
    uint8 constant TIER_DEMO = 3;   // 演示档 0.0003 ETH
    uint8 constant TIER_SINGLE = 0; // 单项 0.0001 ETH
    string constant SUBJECT = "Dalian seawater oil spill";

    uint256 fundedTopic = uint256(keccak256("Funded(uint256,bytes32,uint8,uint256,uint256)"));
    uint256 reportTopic = uint256(keccak256("ReportSubmitted(uint256,bytes32,address)"));
    uint256 shippedTopic = uint256(keccak256("Shipped(uint256,uint256)"));
    uint256 receivedTopic = uint256(keccak256("Received(uint256,uint256,bool)"));

    MockSystem system;
    MockProxy proxy;
    CaseFunding funding;
    DrawReactive reactive;
    CaseLedger ledger;

    address labA = address(0xA1);
    address labB = address(0xB2);
    address labC = address(0xC3);

    function setUp() public {
        MockSystem impl = new MockSystem();
        vm.etch(0x8888888888888888888888888888888888888888, address(impl).code);
        system = MockSystem(payable(0x8888888888888888888888888888888888888888));
        proxy = new MockProxy();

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

        _registerLab(labA, 15);
        _registerLab(labB, 15);
        _registerLab(labC, 15);
        vm.roll(block.number + 101);
    }

    function _registerLab(address lab_, uint8 mask_) internal {
        uint256 stake = funding.stakeAmount();
        vm.deal(lab_, 1 ether);
        vm.prank(lab_);
        ledger.registerLab{ value: stake }(mask_);
    }

    // ---------- 伪造事件日志 ----------

    /// @dev 纯本地算档位金额，不能用 funding.tierTarget()：那是外部调用，
    ///      会吃掉调用点的 vm.prank / vm.expectRevert（两者只对「下一次调用」生效）。
    function _targetOf(uint8 tier_) internal pure returns (uint256) {
        if (tier_ == 0) return 0.0001 ether;
        if (tier_ == 1) return 0.0002 ether;
        return 0.0003 ether;
    }

    function _fundedLog(uint256 caseId, bytes32 subjectHash, uint8 tier, uint256 fundedAt, uint256 txHash)
        internal view returns (IReactive.LogRecord memory l)
    {
        l.chainId = SEPOLIA;
        l.contractAddress = address(funding);
        l.topic0 = fundedTopic;
        l.topic1 = caseId;
        l.topic2 = uint256(subjectHash);
        l.topic3 = tier;
        // ⚠️ 必须按真链布局伪造：Funded 的 data = abi.encode(total, fundedAt) 两个 uint256。
        //    旧版这里只写 abi.encode(fundedAt)，把 total 当时间戳的 bug 给掩护过去了。
        l.data = abi.encode(_targetOf(tier), fundedAt);
        l.txHash = txHash;
        l.opCode = 2;
    }

    function _cronLog() internal view returns (IReactive.LogRecord memory l) {
        l.chainId = 31_337;
        l.contractAddress = CRON_SOURCE;
        l.topic0 = CRON_TOPIC;
        l.opCode = 2;
    }

    function _ledgerLog(uint256 caseId, uint256 topic0_, bytes memory data_) internal view returns (IReactive.LogRecord memory l) {
        l.chainId = SEPOLIA;
        l.contractAddress = address(ledger);
        l.topic0 = topic0_;
        l.topic1 = caseId;
        l.data = data_;
        l.opCode = 2;
    }

    // ---------- 流程 helper ----------

    function _deliverLast() internal {
        ISystemContract.CallbackConfiguration_V_1_0 memory r = system.lastRequest();
        (bool ok, ) = proxy.deliver(address(ledger), address(reactive), r.payload);
        require(ok, "callback failed");
    }

    function _createFundDraw(uint256 txHash, uint8 tier) internal returns (uint256 caseId) {
        caseId = funding.createCase(SUBJECT, tier); // creator = this
        uint256 target = funding.tierTarget(tier);
        vm.deal(address(this), target + 1);
        funding.fund{ value: target }(caseId);
        vm.prank(address(system));
        reactive.react(_fundedLog(caseId, keccak256(bytes(SUBJECT)), tier, block.timestamp, txHash));
        _deliverLast();
    }

    function _ship(uint256 caseId) internal {
        vm.prank(address(this)); // creator
        ledger.markShipped(caseId);
        uint256 shippedAt = ledger.getRecord(caseId).shippedAt;
        vm.prank(address(system));
        reactive.react(_ledgerLog(caseId, shippedTopic, abi.encode(shippedAt)));
    }

    function _receive(uint256 caseId, address lab_) internal {
        vm.prank(lab_);
        ledger.confirmReceived(caseId);
        uint256 receivedAt = ledger.getRecord(caseId).receivedAt;
        vm.prank(address(system));
        reactive.react(_ledgerLog(caseId, receivedTopic, abi.encode(receivedAt, false)));
    }

    function _report(uint256 caseId, address lab_) internal {
        vm.prank(lab_);
        ledger.submitReport(caseId, keccak256("lab report full text"));
        vm.prank(address(system));
        reactive.react(_ledgerLog(caseId, reportTopic, abi.encode(0)));
    }

    function _warpPast(uint256 seconds_) internal {
        vm.warp(block.timestamp + seconds_);
    }

    // ================= 档位 + 出资人 =================

    function test_tierDeterminesTarget_cannotSelfSet() public {
        assertEq(funding.getCase(funding.createCase(SUBJECT, TIER_SINGLE)).target, 0.0001 ether);
        assertEq(funding.getCase(funding.createCase(SUBJECT, TIER_FULL)).target, 0.0003 ether);
        assertEq(funding.getCase(funding.createCase(SUBJECT, TIER_DEMO)).target, 0.0003 ether);
    }

    function test_badTierRejected() public {
        vm.expectRevert(CaseFunding.BadTier.selector);
        funding.createCase(SUBJECT, 9);
    }

    function test_emptySubjectRejected() public {
        vm.expectRevert(CaseFunding.EmptySubject.selector);
        funding.createCase("", TIER_FULL);
    }

    function test_fundersRecordedProportionally() public {
        uint256 caseId = funding.createCase(SUBJECT, TIER_FULL);
        address zhang = address(0x111);
        address li = address(0x222);
        vm.deal(zhang, 1 ether);
        vm.deal(li, 1 ether);
        vm.prank(zhang);
        funding.fund{ value: 0.00021 ether }(caseId);
        vm.prank(li);
        funding.fund{ value: 0.00009 ether }(caseId);

        assertEq(funding.contribution(caseId, zhang), 0.00021 ether);
        assertEq(funding.contribution(caseId, li), 0.00009 ether);
        assertEq(funding.funderCount(caseId), 2);
        assertTrue(funding.getCase(caseId).funded);
    }

    function test_creatorRecordedForShipPermission() public {
        uint256 caseId = funding.createCase(SUBJECT, TIER_FULL);
        assertEq(funding.getCase(caseId).creator, address(this));
    }

    // ================= 抽签 + 订 Cron =================

    function test_react_drawsFromEligibleLabs_noDeadlineYet() public {
        uint256 reqBefore = system.requestCount();
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        assertEq(system.requestCount(), reqBefore + 1);
        assertEq(ledger.drawnCount(), 1);

        CaseLedger.Record memory r = ledger.getRecord(caseId);
        assertTrue(r.lab == labA || r.lab == labB || r.lab == labC, "lab is one of registered labs");
        assertEq(r.originTxHash, 12345);
        assertGt(r.drawnAt, 0);
        assertEq(r.deadline, 0, "no countdown at draw time"); // 关键：抽签后不计时
        assertEq(r.shippedAt, 0);
        assertEq(r.receivedAt, 0);
    }

    function test_react_onlySystem() public {
        vm.expectRevert();
        reactive.react(_fundedLog(1, keccak256(bytes(SUBJECT)), TIER_FULL, block.timestamp, 1));
    }

    function test_duplicateFundedSkipped() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        uint256 reqBefore = system.requestCount();
        vm.prank(address(system));
        reactive.react(_fundedLog(caseId, keccak256(bytes(SUBJECT)), TIER_FULL, block.timestamp, 999));
        assertEq(system.requestCount(), reqBefore);
        assertEq(reactive.activeCases(), 1);
    }

    function test_noCronSubscribedAtDeployment() public {
        assertFalse(reactive.cronSubscribed(), "deploy must not subscribe Cron");
        assertEq(reactive.activeCases(), 0);
        // 部署时只有 4 条订阅：Funded + 账本三事件，没有 Cron
        assertEq(system.subCount(), 4);
        for (uint256 i; i < system.subCount(); i++) {
            (, , uint256 topic0_, , , ) = system.subs(i);
            assertNotEq(topic0_, CRON_TOPIC, "no Cron at deploy");
        }
    }

    function test_cronSubscribedOnFunded_andPhase1Deadline() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        assertTrue(reactive.cronSubscribed(), "Cron subscribed on Funded");
        assertEq(reactive.activeCases(), 1);
        assertEq(reactive.watchPhase(caseId), reactive.PHASE_SHIPPING());
        assertEq(reactive.watchDeadline(caseId), block.timestamp + 2 minutes);
    }

    // ================= 名单快照 + 延迟生效 =================

    function test_labRegisteredAfterCaseStart_notInSnapshot() public {
        address lateLab = address(0xD4);
        _registerLab(lateLab, 15);
        assertEq(ledger.eligibleCount(TIER_FULL), 3, "late lab not effective yet");
        vm.roll(block.number + 101);
        assertEq(ledger.eligibleCount(TIER_FULL), 4, "now effective");
    }

    function test_labDeclaringOnlySingle_neverDrawnForFull() public {
        address singleOnly = address(0xE5);
        _registerLab(singleOnly, uint8(1 << TIER_SINGLE));
        vm.roll(block.number + 101);
        assertEq(ledger.eligibleCount(TIER_FULL), 3);
        assertEq(ledger.eligibleCount(TIER_SINGLE), 4);
    }

    function test_removedLabStillInExistingCaseSnapshot() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        address drawn = ledger.getRecord(caseId).lab;
        vm.prank(drawn);
        ledger.removeLab();
        assertEq(ledger.eligibleCount(TIER_FULL), 3, "still in pool before delay");
        vm.roll(block.number + 101);
        assertEq(ledger.eligibleCount(TIER_FULL), 2, "out of pool after delay");
    }

    // ================= 三段推进 + 权限 =================

    function test_onlyCreatorCanShip() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        vm.prank(labA);
        vm.expectRevert(CaseLedger.NotCreator.selector);
        ledger.markShipped(caseId);
    }

    function test_ship_then_noDeadlineOnLedger_untilReceived() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        _ship(caseId);
        CaseLedger.Record memory r = ledger.getRecord(caseId);
        assertGt(r.shippedAt, 0);
        assertEq(r.receivedAt, 0);
        assertEq(r.deadline, 0, "ledger deadline still zero before receive");
        assertEq(reactive.watchPhase(caseId), reactive.PHASE_RECEIVING());
        assertEq(reactive.watchDeadline(caseId), r.shippedAt + 2 minutes);
    }

    function test_onlyDrawnLabCanConfirmReceived() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        _ship(caseId);
        address drawn = ledger.getRecord(caseId).lab;
        address wrong = drawn == labA ? labB : labA;
        vm.prank(wrong);
        vm.expectRevert(CaseLedger.NotDrawnLab.selector);
        ledger.confirmReceived(caseId);
    }

    function test_confirmReceived_startsOneMinute() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        _ship(caseId);
        address drawn = ledger.getRecord(caseId).lab;
        _receive(caseId, drawn);
        CaseLedger.Record memory r = ledger.getRecord(caseId);
        assertGt(r.receivedAt, 0);
        assertEq(r.deadline, r.receivedAt + 1 minutes);
        assertEq(reactive.watchPhase(caseId), reactive.PHASE_REPORTING());
    }

    // ================= 交报告 + 打款 =================

    function test_submitReport_paysLabAndClearsWatch() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        CaseLedger.Record memory before = ledger.getRecord(caseId);
        _ship(caseId);
        _receive(caseId, before.lab);

        uint256 balBefore = before.lab.balance;
        _report(caseId, before.lab);

        CaseLedger.Record memory reported = ledger.getRecord(caseId);
        assertEq(reported.reportHash, keccak256("lab report full text"));
        assertEq(ledger.reportedCount(), 1);
        assertEq(before.lab.balance - balBefore, funding.tierTarget(TIER_FULL), "lab receives bounty");
        assertTrue(funding.getCase(caseId).paid);
        assertEq(reactive.watchDeadline(caseId), 0, "watch cleared");
        assertEq(reactive.activeCases(), 0, "no active cases");
        assertFalse(reactive.cronSubscribed(), "Cron unsubscribed after case end");
        assertEq(system.unsubCount(), 1, "one unsubscribe fired");
    }

    function test_cannotSubmitBeforeReceived() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        address drawn = ledger.getRecord(caseId).lab;
        vm.prank(drawn);
        vm.expectRevert(CaseLedger.NotReceived.selector);
        ledger.submitReport(caseId, keccak256("report"));
    }

    function test_onlyDrawnLabCanSubmit() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        CaseLedger.Record memory r = ledger.getRecord(caseId);
        _ship(caseId);
        _receive(caseId, r.lab);
        address wrongLab = r.lab == labA ? labB : labA;
        vm.prank(wrongLab);
        vm.expectRevert(CaseLedger.NotDrawnLab.selector);
        ledger.submitReport(caseId, keccak256("report"));
    }

    function test_cannotSubmitTwice() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        address drawn = ledger.getRecord(caseId).lab;
        _ship(caseId);
        _receive(caseId, drawn);
        _report(caseId, drawn);
        vm.prank(drawn);
        vm.expectRevert(CaseLedger.AlreadyReported.selector);
        ledger.submitReport(caseId, keccak256("report"));
    }

    // ================= 三段超时 =================

    function test_phase1Timeout_fullRefund_noSlash() public {
        uint256 caseId = funding.createCase(SUBJECT, TIER_FULL);
        vm.deal(address(this), 1 ether);
        funding.fund{ value: 0.0003 ether }(caseId);
        vm.prank(address(system));
        reactive.react(_fundedLog(caseId, keccak256(bytes(SUBJECT)), TIER_FULL, block.timestamp, 12345));
        _deliverLast();
        address drawn = ledger.getRecord(caseId).lab;
        uint256 stakeBefore = funding.stakes(drawn);
        uint256 balBefore = address(this).balance;

        _warpPast(2 minutes + 1);
        vm.prank(address(system));
        reactive.react(_cronLog());
        assertEq(system.requestCount() > 0, true);
        _deliverLast();

        assertTrue(funding.getCase(caseId).refunded, "refunded");
        assertEq(address(this).balance - balBefore, 0.0003 ether, "full bounty back");
        assertEq(funding.stakes(drawn), stakeBefore, "no slash in phase 1");
        assertEq(reactive.cronSubscribed(), false, "Cron unsubscribed");
        assertEq(reactive.activeCases(), 0);
    }

    function test_phase2Timeout_defaultReceived_thenPhase3() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        address drawn = ledger.getRecord(caseId).lab;
        _ship(caseId);
        uint256 shippedAt = ledger.getRecord(caseId).shippedAt;
        uint256 reqBefore = system.requestCount();

        _warpPast(2 minutes + 1);
        vm.prank(address(system));
        reactive.react(_cronLog());
        assertEq(system.requestCount(), reqBefore + 1, "default-received callback fired");
        _deliverLast();

        CaseLedger.Record memory r = ledger.getRecord(caseId);
        assertEq(r.receivedAt, shippedAt + 2 minutes, "default received at shippedAt+2min");
        assertEq(r.deadline, r.receivedAt + 1 minutes, "phase 3 countdown started");
        assertEq(reactive.watchPhase(caseId), reactive.PHASE_REPORTING());
        assertNotEq(reactive.watchDeadline(caseId), 0, "watch NOT cleared, moved to phase 3");
        assertTrue(reactive.cronSubscribed(), "Cron still subscribed");
        assertEq(reactive.activeCases(), 1);

        // 默认接收后，中签实验室仍可在第③段交报告拿赏金
        uint256 balBefore = drawn.balance;
        _report(caseId, drawn);
        assertEq(drawn.balance - balBefore, funding.tierTarget(TIER_FULL));
    }

    function test_phase3Timeout_refundAndSlash() public {
        uint256 caseId = funding.createCase(SUBJECT, TIER_FULL);
        address zhang = address(0x111);
        address li = address(0x222);
        vm.deal(zhang, 1 ether);
        vm.deal(li, 1 ether);
        vm.prank(zhang);
        funding.fund{ value: 0.00021 ether }(caseId);
        vm.prank(li);
        funding.fund{ value: 0.00009 ether }(caseId);
        vm.prank(address(system));
        reactive.react(_fundedLog(caseId, keccak256(bytes(SUBJECT)), TIER_FULL, block.timestamp, 12345));
        _deliverLast();
        address drawn = ledger.getRecord(caseId).lab;
        _ship(caseId);
        _receive(caseId, drawn);

        uint256 zBefore = zhang.balance;
        uint256 lBefore = li.balance;
        uint256 stakeBefore = funding.stakes(drawn);

        _warpPast(1 minutes + 1);
        vm.prank(address(system));
        reactive.react(_cronLog());
        _deliverLast();

        // 赏金 0.0003 全退 + 押金 0.0003 按 7:3 分
        assertEq(zhang.balance - zBefore, 0.00042 ether, "70% bounty + 70% slashed stake");
        assertEq(li.balance - lBefore, 0.00018 ether, "30% bounty + 30% slashed stake");
        assertEq(stakeBefore - funding.stakes(drawn), funding.stakeAmount(), "stake slashed");
        assertTrue(funding.getCase(caseId).refunded);
        assertTrue(ledger.getRecord(caseId).refunded);
        assertFalse(reactive.cronSubscribed());
    }

    function test_timeout_noDoubleRefund() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        _warpPast(2 minutes + 1);
        vm.prank(address(system));
        reactive.react(_cronLog());
        _deliverLast();
        assertTrue(funding.getCase(caseId).refunded);

        uint256 reqBefore = system.requestCount();
        vm.prank(address(system));
        reactive.react(_cronLog());
        assertEq(system.requestCount(), reqBefore, "no new callback after cleared");
        assertFalse(reactive.cronSubscribed(), "no duplicate unsubscribe");
    }

    function test_cronUnsubscribedOnlyWhenLastCaseEnds() public {
        uint256 c1 = _createFundDraw(111, TIER_FULL);
        uint256 c2 = _createFundDraw(222, TIER_FULL);
        assertTrue(reactive.cronSubscribed());
        assertEq(reactive.activeCases(), 2);

        _ship(c1);
        _receive(c1, ledger.getRecord(c1).lab);
        _report(c1, ledger.getRecord(c1).lab);
        assertEq(reactive.activeCases(), 1);
        assertTrue(reactive.cronSubscribed(), "still subscribed: case 2 running");
        assertEq(system.unsubCount(), 0);

        _ship(c2);
        _receive(c2, ledger.getRecord(c2).lab);
        _report(c2, ledger.getRecord(c2).lab);
        assertEq(reactive.activeCases(), 0);
        assertFalse(reactive.cronSubscribed(), "unsubscribed after last case");
        assertEq(system.unsubCount(), 1);
    }

    function test_unsubscribeUsesExactSubscribeParams() public {
        // 找到部署时订 Cron 的那条订阅（_createFundDraw 里 Funded 触发订）
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        uint256 cronSubIndex;
        bool found;
        for (uint256 i; i < system.subCount(); i++) {
            (, , uint256 topic0_, , , ) = system.subs(i);
            if (topic0_ == CRON_TOPIC) { cronSubIndex = i; found = true; break; }
        }
        assertTrue(found, "Cron subscription exists");

        _ship(caseId);
        _receive(caseId, ledger.getRecord(caseId).lab);
        _report(caseId, ledger.getRecord(caseId).lab);

        assertEq(system.unsubCount(), 1);
        (uint256 c1, address a1, uint256 t01, uint256 t11, uint256 t21, uint256 t31) = system.subs(cronSubIndex);
        (uint256 c2, address a2, uint256 t02, uint256 t12, uint256 t22, uint256 t32) = system.unsubs(0);
        assertEq(c2, c1, "same chainId");
        assertEq(a2, a1, "same source");
        assertEq(t02, t01, "same topic0");
        assertEq(t12, t11, "same topic1");
        assertEq(t22, t21, "same topic2");
        assertEq(t32, t31, "same topic3");
    }

    function test_pausedStopsCronScan() public {
        uint256 caseId = _createFundDraw(12345, TIER_DEMO);
        reactive.setPaused(true);
        _warpPast(3 minutes);
        uint256 reqBefore = system.requestCount();
        vm.prank(address(system));
        reactive.react(_cronLog());
        assertEq(system.requestCount(), reqBefore, "paused -> no callback");
        assertNotEq(reactive.watchDeadline(caseId), 0);
    }

    // ================= 再验一次 + 权限 =================

    function test_retestSameSubject_keepsHistory() public {
        uint256 case1 = _createFundDraw(111, TIER_FULL);
        uint256 case2 = _createFundDraw(222, TIER_FULL);
        bytes32 sh = keccak256(bytes(SUBJECT));
        uint256[] memory history = ledger.getHistory(sh);
        assertEq(history.length, 2);
        assertEq(history[0], case1);
        assertEq(history[1], case2);
        assertEq(ledger.drawnCount(), 2);
    }

    function test_onDrawn_rejectsDirectCall() public {
        bytes memory payload = abi.encodeWithSignature(
            "onDrawn(address,uint256,bytes32,uint256,uint256)",
            address(reactive), 1, keccak256(bytes(SUBJECT)), 0, 1
        );
        (bool ok, ) = address(ledger).call(payload);
        assertFalse(ok, "direct call not from proxy rejected");
    }

    function test_onDefaultReceived_rejectsDirectCall() public {
        bytes memory payload = abi.encodeWithSignature(
            "onDefaultReceived(address,uint256,uint256)",
            address(reactive), 1, block.timestamp
        );
        (bool ok, ) = address(ledger).call(payload);
        assertFalse(ok, "direct call not from proxy rejected");
    }

    // ================= 保险①：只在该触发时触发 / 只认指定地址 =================

    function test_setLedger_onlyOwner() public {
        CaseFunding fresh = new CaseFunding(); // OWNER = this
        vm.prank(address(0xBEEF));
        vm.expectRevert(CaseFunding.NotOwner.selector);
        fresh.setLedger(address(ledger));

        fresh.setLedger(address(ledger));
        assertEq(fresh.ledger(), address(ledger));
        vm.expectRevert(CaseFunding.LedgerAlreadySet.selector);
        fresh.setLedger(address(0xDEAD));
    }

    function test_onTimeout_rejectsPrematureCallback() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL); // 段①，离 2 分钟还早
        bytes memory payload = abi.encodeWithSignature("onTimeout(address,uint256)", address(0), caseId);
        (bool ok, ) = proxy.deliver(address(ledger), address(reactive), payload);
        require(ok, "premature callback is ignored, not reverted");
        assertFalse(ledger.getRecord(caseId).refunded, "no refund before deadline");
        assertFalse(funding.getCase(caseId).refunded);
        assertEq(funding.totalSettled(), 0, "no money moved");
    }

    function test_onDefaultReceived_rejectsPrematureCallback() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        _ship(caseId);
        uint256 shippedAt = ledger.getRecord(caseId).shippedAt;
        bytes memory payload = abi.encodeWithSignature(
            "onDefaultReceived(address,uint256,uint256)", address(0), caseId, shippedAt + 2 minutes
        );
        (bool ok, ) = proxy.deliver(address(ledger), address(reactive), payload);
        require(ok, "premature callback is ignored, not reverted");
        assertEq(ledger.getRecord(caseId).receivedAt, 0, "no default receive before 2 minutes");
        assertEq(ledger.getRecord(caseId).deadline, 0);
    }

    // ================= 保险②：同一件事不做两次 =================

    function test_duplicateOnDrawn_noDoubleCount() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        address firstLab = ledger.getRecord(caseId).lab;
        // 同一条抽签回调重放一次
        ISystemContract.CallbackConfiguration_V_1_0 memory r = system.lastRequest();
        (bool ok, ) = proxy.deliver(address(ledger), address(reactive), r.payload);
        require(ok, "duplicate callback should not revert");
        assertEq(ledger.drawnCount(), 1, "no double count");
        assertEq(ledger.getHistory(keccak256(bytes(SUBJECT))).length, 1, "no duplicate history");
        assertEq(ledger.getRecord(caseId).lab, firstLab, "record unchanged");
    }

    // ================= 保险③：金额上限（单次 / 累计） =================

    function test_fund_cannotOverflowTarget() public {
        uint256 caseId = funding.createCase(SUBJECT, TIER_SINGLE); // 0.0001 ETH
        vm.deal(address(this), 1 ether);
        vm.expectRevert(CaseFunding.OverFund.selector);
        funding.fund{ value: 0.0002 ether }(caseId);
        assertEq(funding.getCase(caseId).raised, 0);
    }

    function test_payout_respectsSingleCap() public {
        uint256 caseId = funding.createCase(SUBJECT, TIER_FULL);
        vm.deal(address(this), 1 ether);
        funding.fund{ value: 0.0003 ether }(caseId);

        // 模拟异常状态：把 raised 抬到单笔上限之上（正常 fund 已不允许超募）。
        // cases mapping 在 slot 9，Case.raised 是 struct 内第 7 个字段 → base+6。
        bytes32 base = keccak256(abi.encode(caseId, uint256(9)));
        vm.store(address(funding), bytes32(uint256(base) + 6), bytes32(funding.MAX_PAYOUT() + 1));
        assertEq(funding.getCase(caseId).raised, funding.MAX_PAYOUT() + 1, "storage slot assumption holds");

        vm.prank(address(ledger)); // payout 只认账本地址
        vm.expectRevert(CaseFunding.PayoutCapExceeded.selector);
        funding.payout(caseId, labA);
        assertFalse(funding.getCase(caseId).paid);
    }

    function test_totalSettledCap_stopsFurtherSettlement() public {
        uint256 caseId = funding.createCase(SUBJECT, TIER_FULL);
        vm.deal(address(this), 1 ether);
        funding.fund{ value: 0.0003 ether }(caseId);

        // 模拟前面若干单已把累计额度用到顶（totalSettled 在 slot 14）
        vm.store(address(funding), bytes32(uint256(14)), bytes32(funding.MAX_TOTAL_SETTLED()));
        assertEq(funding.totalSettled(), funding.MAX_TOTAL_SETTLED(), "storage slot assumption holds");

        vm.prank(address(ledger));
        vm.expectRevert(CaseFunding.SettlementCapExceeded.selector);
        funding.payout(caseId, labA);
        assertFalse(funding.getCase(caseId).paid);
        assertEq(funding.totalSettled(), funding.MAX_TOTAL_SETTLED(), "revert rolls back accounting");
    }

    function test_normalSettlement_recordsTotalSettled() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        CaseLedger.Record memory before = ledger.getRecord(caseId);
        _ship(caseId);
        _receive(caseId, before.lab);
        _report(caseId, before.lab);
        assertEq(funding.totalSettled(), 0.0003 ether, "one normal payout accounted");
    }

    // ================= 真链 data 布局 + 订阅止损 =================

    function test_fundedData_twoWords_deadlineCorrect() public {
        uint256 caseId = funding.createCase(SUBJECT, TIER_FULL);
        uint256 target = funding.tierTarget(TIER_FULL);
        vm.deal(address(this), target + 1);
        funding.fund{ value: target }(caseId);
        uint256 fundedAt = block.timestamp;

        vm.prank(address(system));
        reactive.react(_fundedLog(caseId, keccak256(bytes(SUBJECT)), TIER_FULL, fundedAt, 12345));

        assertEq(reactive.watchDeadline(caseId), fundedAt + 2 minutes, "deadline uses 2nd word fundedAt");
        assertNotEq(reactive.watchDeadline(caseId), target + 2 minutes, "must not mistake total for a timestamp");
        assertTrue(reactive.cronSubscribed());
    }

    function test_hardWatchCap_forcesUnsubscribe() public {
        uint256 caseId = _createFundDraw(12345, TIER_FULL);
        assertTrue(reactive.cronSubscribed());

        _warpPast(reactive.MAX_WATCH() + 1);
        vm.prank(address(system));
        reactive.react(_cronLog());
        assertEq(reactive.abortedCount(), 1, "hard cap fired");

        _deliverLast();
        assertTrue(funding.getCase(caseId).refunded, "bounty refunded on abort");
        assertEq(reactive.watchDeadline(caseId), 0, "watch cleared in the same tick");
        assertEq(reactive.activeCases(), 0);
        assertFalse(reactive.cronSubscribed(), "Cron unsubscribed in the same tick");
    }

    function test_emergencyUnsubscribe_byOwner() public {
        _createFundDraw(12345, TIER_FULL);
        assertTrue(reactive.cronSubscribed());

        vm.prank(address(0xBEEF));
        vm.expectRevert(DrawReactive.NotOwner.selector);
        reactive.emergencyUnsubscribe();

        reactive.emergencyUnsubscribe();
        assertFalse(reactive.cronSubscribed(), "owner can stop billing without waiting for a tick");
        assertEq(system.unsubCount(), 1);
    }

    function test_activeCasesZero_selfHeal() public {
        _createFundDraw(12345, TIER_FULL);
        assertTrue(reactive.cronSubscribed());

        // 模拟状态不一致：待办清单被清空，但订阅开关还挂着（activeCases 在 slot 10）
        vm.store(address(reactive), bytes32(uint256(10)), bytes32(0));
        assertEq(reactive.activeCases(), 0, "storage slot assumption holds");

        vm.prank(address(system));
        reactive.react(_cronLog());
        assertFalse(reactive.cronSubscribed(), "self-heal unsubscribes on next tick");
        assertEq(system.unsubCount(), 1);
    }
}
