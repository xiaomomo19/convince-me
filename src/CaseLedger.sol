// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";
import { CaseFunding } from "./CaseFunding.sol";

/// @title CaseLedger — 目标链（Sepolia）账本合约
/// @notice 收 Reactive 回调、管实验室名单（质押+快照+延迟生效）、存报告指纹、触发打款/退款。
/// @dev    demo 简化：实验室不认证资质；报告全文不上链只存指纹。资金统一在 CaseFunding 托管。
contract CaseLedger is AbstractCallback {
    error NotOwner();
    error ZeroAddress();
    error BadTierMask();
    error LabAlreadyActive();
    error LabNotActive();
    error InsufficientStake();
    error BadLabIndex();
    error CaseNotDrawn();
    error AlreadyReported();
    error NotDrawnLab();
    error EmptyReportHash();
    error NotTimedOut();
    error NotCreator();
    error NotShipped();
    error NotReceived();
    error AlreadyReceived();

    struct LabInfo {
        address lab;
        uint8 tierMask;      // bit i = 能接档位 i
        uint256 effectiveBlock; // 从该块起生效（登记/移除都延迟 LISTING_DELAY 块）
        uint256 removedBlock;   // 从该块起失效；type(uint256).max = 从未移除
        bool exists;
    }

    struct Record {
        uint256 caseId;
        bytes32 subjectHash;
        address lab;
        bytes32 reportHash;
        uint256 originTxHash;
        uint256 shippedAt;   // 发起人点「已送达」的时刻（第①段终点 / 第②段起点）
        uint256 receivedAt;  // 实验室接收时刻（手动或默认），0 = 还没接收
        uint256 deadline;    // 当前段的截止时间：接收后 = receivedAt + REPORT_WINDOW（第③段 1 分钟）
        uint256 drawnAt;
        uint256 reportedAt;
        bool refunded;
    }

    event Drawn(uint256 indexed caseId, bytes32 indexed subjectHash, address indexed lab);
    /// @notice topic1 = caseId，Reactive 订阅它把待办从段①推进到段②（2 分钟）
    event Shipped(uint256 indexed caseId, uint256 shippedAt);
    /// @notice topic1 = caseId，Reactive 订阅它把待办从段②推进到段③（1 分钟）。defaulted=true 为超时默认接收
    event Received(uint256 indexed caseId, uint256 receivedAt, bool defaulted);
    /// @notice topic1 = caseId，Reactive 订阅它来把该 case 从超时待办里划掉
    event ReportSubmitted(uint256 indexed caseId, bytes32 indexed reportHash, address indexed lab);
    event LabRegistered(address indexed lab, uint8 tierMask, uint256 effectiveBlock);
    event LabRemoved(address indexed lab, uint256 effectiveBlock);
    event NoLabRefund(uint256 indexed caseId);
    event TimedOut(uint256 indexed caseId, address indexed lab);

    uint256 public constant LISTING_DELAY = 100; // 名单改动延迟生效的块数（demo 可缩小）
    /// @notice 三段窗口，与 DrawReactive.sol 的常量必须一致；账本用它们复查回调是否真的到期
    uint256 public constant SHIP_WINDOW = 2 minutes;
    uint256 public constant RECEIVE_WINDOW = 2 minutes;
    /// @notice 第③段交报告窗口：1 分钟（3 分钟演示要真演超时退款）
    uint256 public constant REPORT_WINDOW = 1 minutes;

    address public immutable OWNER;
    CaseFunding public immutable funding;

    LabInfo[] private _labs;
    mapping(address => uint256) private _labIndexPlusOne;
    mapping(uint256 => Record) private _records;
    uint256 public drawnCount;
    uint256 public reportedCount;
    mapping(bytes32 => uint256[]) private _historyBySubject;

    modifier onlyOwner() {
        if (msg.sender != OWNER) revert NotOwner();
        _;
    }

    constructor(
        IPayable proxy_,
        address reactive_,
        address funding_
    ) payable AbstractCallback(proxy_, reactive_) {
        OWNER = msg.sender;
        funding = CaseFunding(funding_);
    }

    /// @notice 实验室自行登记：先质押（转调 funding.stakeLab），再声明能接哪些档位。
    ///         生效延迟 LISTING_DELAY 块，防止项目方临时塞自己人。
    function registerLab(uint8 tierMask_) external payable {
        if (tierMask_ == 0) revert BadTierMask();
        uint256 idx = _labIndexPlusOne[msg.sender];
        if (idx != 0 && _labs[idx - 1].exists && _labs[idx - 1].removedBlock == type(uint256).max) revert LabAlreadyActive();
        funding.stakeLab{value: msg.value}(msg.sender);
        uint256 effective = block.number + LISTING_DELAY;
        if (idx == 0) {
            _labs.push(LabInfo({
                lab: msg.sender,
                tierMask: tierMask_,
                effectiveBlock: effective,
                removedBlock: type(uint256).max,
                exists: true
            }));
            _labIndexPlusOne[msg.sender] = _labs.length;
        } else {
            LabInfo storage info = _labs[idx - 1];
            info.tierMask = tierMask_;
            info.effectiveBlock = effective;
            info.removedBlock = type(uint256).max;
            info.exists = true;
        }
        emit LabRegistered(msg.sender, tierMask_, effective);
    }

    /// @notice 实验室自行退出；也是延迟 LISTING_DELAY 块生效，已发起的 case 快照不受影响
    function removeLab() external {
        uint256 idx = _labIndexPlusOne[msg.sender];
        if (idx == 0 || !_labs[idx - 1].exists) revert LabNotActive();
        LabInfo storage info = _labs[idx - 1];
        if (info.removedBlock != type(uint256).max) revert LabNotActive();
        info.removedBlock = block.number + LISTING_DELAY;
        emit LabRemoved(msg.sender, info.removedBlock);
    }

    /// @notice 某实验室在某 case 的快照时刻是否有资格接该档位
    /// @dev    登记生效块 <= 发起块 < 移除生效块，且声明能接该档，且押金仍足额
    function _eligible(LabInfo storage info_, uint256 snapshotBlock_, uint8 tier_) internal view returns (bool) {
        if (!info_.exists) return false;
        if (info_.effectiveBlock > snapshotBlock_) return false;
        if (snapshotBlock_ >= info_.removedBlock) return false;
        if ((info_.tierMask & (1 << tier_)) == 0) return false;
        if (funding.stakes(info_.lab) < funding.stakeAmount()) return false;
        return true;
    }

    /// @notice 某档位当前有效的候选实验室数量（前端展示用）
    function eligibleCount(uint8 tier_) external view returns (uint256 count) {
        uint256 sb = block.number;
        for (uint256 i; i < _labs.length; i++) {
            if (_eligible(_labs[i], sb, tier_)) count++;
        }
    }

    /// @notice 被 Callback Proxy 调用：记录抽签结果。
    ///         随机种子由 Reactive 给出；在「发起时快照内 + 声明能接该档」的实验室里取模选。
    function onDrawn(
        address reactive_,
        uint256 caseId_,
        bytes32 subjectHash_,
        uint256 seed_,
        uint256 originTxHash_
    ) external onlyServiceProvider onlyCallbackSender(reactive_) {
        // 幂等：同一条抽签回调重放只算一次，否则 drawnCount / 历史会重复累加、记录被覆盖
        if (_records[caseId_].lab != address(0)) return;
        CaseFunding.Case memory c = funding.getCase(caseId_);
        if (c.id == 0 || c.paid || c.refunded) return;

        // 先筛出有资格的候选
        address[] memory candidates = new address[](_labs.length);
        uint256 n;
        for (uint256 i; i < _labs.length; i++) {
            if (_eligible(_labs[i], c.snapshotBlock, c.tier)) {
                candidates[n++] = _labs[i].lab;
            }
        }

        // 无人声明能接该档 → 自动全额退款（同超时退款，不罚任何人）
        if (n == 0) {
            funding.refundTimeout(caseId_, address(0));
            emit NoLabRefund(caseId_);
            return;
        }

        address lab = candidates[seed_ % n];
        // 抽签只定实验室，不开始任何倒计时；计时从发起人点「已送达」才开始。
        _records[caseId_] = Record({
            caseId: caseId_,
            subjectHash: subjectHash_,
            lab: lab,
            reportHash: bytes32(0),
            originTxHash: originTxHash_,
            shippedAt: 0,
            receivedAt: 0,
            deadline: 0,
            drawnAt: block.timestamp,
            reportedAt: 0,
            refunded: false
        });
        drawnCount += 1;
        _historyBySubject[subjectHash_].push(caseId_);
        emit Drawn(caseId_, subjectHash_, lab);
    }

    /// @notice 发起人点「已送达」：只认 createCase 的人，开启第②段（Reactive 收到 Shipped 后计 2 分钟）
    function markShipped(uint256 caseId_) external {
        CaseFunding.Case memory c = funding.getCase(caseId_);
        if (c.id == 0) revert NotShipped();
        if (msg.sender != c.creator) revert NotCreator();
        Record storage r = _records[caseId_];
        if (r.lab == address(0)) revert CaseNotDrawn();
        if (r.shippedAt != 0) revert NotShipped();
        r.shippedAt = block.timestamp;
        emit Shipped(caseId_, r.shippedAt);
    }

    /// @notice 被抽中实验室点「已接收」：手动确认，开启第③段 1 分钟倒计时
    function confirmReceived(uint256 caseId_) external {
        Record storage r = _records[caseId_];
        if (r.lab == address(0)) revert CaseNotDrawn();
        if (r.shippedAt == 0) revert NotShipped();
        if (r.receivedAt != 0) revert AlreadyReceived();
        if (msg.sender != r.lab) revert NotDrawnLab();
        r.receivedAt = block.timestamp;
        r.deadline = r.receivedAt + REPORT_WINDOW;
        emit Received(caseId_, r.receivedAt, false);
    }

    /// @notice Reactive 回调：第②段 2 分钟超时，默认已接收，开启第③段 1 分钟倒计时
    /// @dev    receivedAt_ 由 Reactive 传「应接收时刻」(shippedAt + 2 分钟)，账本与 Reactive 用同一时刻算 deadline
    function onDefaultReceived(address reactive_, uint256 caseId_, uint256 receivedAt_)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive_)
    {
        Record storage r = _records[caseId_];
        if (r.lab == address(0) || r.shippedAt == 0 || r.receivedAt != 0 || r.refunded) return;
        // 复查确实到了第②段截止，且回调给的时刻不晚于当前（不无条件信任回调）
        if (block.timestamp < r.shippedAt + RECEIVE_WINDOW) return;
        if (receivedAt_ > block.timestamp) return;
        r.receivedAt = receivedAt_;
        r.deadline = receivedAt_ + REPORT_WINDOW;
        emit Received(caseId_, r.receivedAt, true);
    }

    /// @notice 被抽中的实验室交报告指纹：链上只存指纹，全文公开可看。
    ///         同时通知 Reactive 把这个 case 从超时待办划掉（靠 ReportSubmitted 事件）。
    function submitReport(uint256 caseId_, bytes32 reportHash_) external {
        if (reportHash_ == bytes32(0)) revert EmptyReportHash();
        Record storage r = _records[caseId_];
        if (r.lab == address(0)) revert CaseNotDrawn();
        if (r.receivedAt == 0) revert NotReceived(); // 必须已进入第③段（手动或默认接收）
        if (r.reportHash != bytes32(0)) revert AlreadyReported();
        if (r.refunded) revert CaseNotDrawn();
        if (msg.sender != r.lab) revert NotDrawnLab();
        if (block.timestamp > r.deadline) revert NotTimedOut();

        r.reportHash = reportHash_;
        r.reportedAt = block.timestamp;
        reportedCount += 1;
        emit ReportSubmitted(caseId_, reportHash_, r.lab);
        funding.payout(caseId_, r.lab);
    }

    /// @notice 被 Reactive 的 Cron 回调：对超时且未交报告的 case 执行退款。
    ///         不无条件信任「回调到达即超时」：账本按自己记的三段时间戳复查确实到点，
    ///         防止 Lasna 侧判定出错 / 提前发回调时把钱错退错罚。
    ///         罚谁看 shippedAt：样品没送达 → 全额退、不罚；已送达（含段②兜底）→ 罚押金。
    ///         签名不加 lab 参数，省掉 Reactive 订 Drawn 事件。
    function onTimeout(address reactive_, uint256 caseId_) external onlyServiceProvider onlyCallbackSender(reactive_) {
        Record storage r = _records[caseId_];
        if (r.lab == address(0) || r.reportHash != bytes32(0) || r.refunded) return;
        CaseFunding.Case memory c = funding.getCase(caseId_);
        if (c.id == 0 || c.paid || c.refunded) return;

        if (r.receivedAt != 0) {
            // 第③段：过了交报告截止才结算
            if (block.timestamp <= r.deadline) return;
        } else if (r.shippedAt != 0) {
            // 第②段异常兜底（正常应由 onDefaultReceived 推进）：两段窗口都走完才结算
            if (block.timestamp <= r.shippedAt + RECEIVE_WINDOW + REPORT_WINDOW) return;
        } else {
            // 第①段：发起人没点已送达，过了 2 分钟才结算
            if (block.timestamp <= c.fundedAt + SHIP_WINDOW) return;
        }

        r.refunded = true;
        address lab = r.lab;
        emit TimedOut(caseId_, lab);
        funding.refundTimeout(caseId_, r.shippedAt == 0 ? address(0) : lab);
    }

    function getRecord(uint256 caseId_) external view returns (Record memory) {
        return _records[caseId_];
    }

    function getHistory(bytes32 subjectHash_) external view returns (uint256[] memory) {
        return _historyBySubject[subjectHash_];
    }

    function labAt(uint256 index_) external view returns (LabInfo memory) {
        return _labs[index_];
    }

    function labLength() external view returns (uint256) {
        return _labs.length;
    }
}
