// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { AbstractCallback } from "@reactive/src/base/AbstractCallback.sol";
import { CaseFunding } from "./CaseFunding.sol";

/// @title CaseLedger — 目标链（Sepolia）账本合约
/// @notice 收 Reactive 回调、管实验室名单（质押+快照+延迟生效）、存报告全文+指纹、触发打款/退款。
/// @dev    demo 简化：实验室不认证资质。报告全文上链、指纹由合约自算，公众可随时读取验证。
///         资金统一在 CaseFunding 托管；故障/迟到场景走无责退款（不抽成、不罚押金）。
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
    error EmptyReport();
    error ReportTooLong();
    error BadReportHash();
    error NotFaultWindow();
    error EmptyTopUp();
    error LabNotActiveForTopUp();
    error LabNotRemoved();
    error WithdrawTooEarly();
    error NothingToWithdraw();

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
        uint256 deadline;    // 当前段的截止时间：接收后 = receivedAt + REPORT_WINDOW（第③段 5 分钟）
        uint256 drawnAt;
        uint256 reportedAt;
        bool refunded;
        string reportText;   // 报告全文（上链，公众可读；指纹由合约按全文自算）
    }

    event Drawn(uint256 indexed caseId, bytes32 indexed subjectHash, address indexed lab);
    /// @notice topic1 = caseId，Reactive 订阅它把待办从段①推进到段②（5 分钟）
    event Shipped(uint256 indexed caseId, uint256 shippedAt);
    /// @notice topic1 = caseId，Reactive 订阅它把待办从段②推进到段③（5 分钟）。defaulted=true 为超时默认接收
    event Received(uint256 indexed caseId, uint256 receivedAt, bool defaulted);
    /// @notice topic1 = caseId，Reactive 订阅它来把该 case 从超时待办里划掉
    event ReportSubmitted(uint256 indexed caseId, bytes32 indexed reportHash, address indexed lab);
    event LabRegistered(address indexed lab, uint8 tierMask, uint256 effectiveBlock);
    event LabRemoved(address indexed lab, uint256 effectiveBlock);
    event NoLabRefund(uint256 indexed caseId);
    event TimedOut(uint256 indexed caseId, address indexed lab);
    /// @notice 故障/迟到/强制作废导致的无责退款：全额退、不抽成、不罚押金
    event FaultRefund(uint256 indexed caseId, bytes32 indexed reason);
    /// @notice 故障补时：把三段截止时间整体后移 pauseSeconds（由 Lasna 测出的停摆时长）
    event PauseCompensated(uint256 indexed caseId, uint256 pauseSeconds);
    /// @notice forceSettle 人工兜底结算（仅 owner，自带时间复查）
    event ForceSettled(uint256 indexed caseId, bool fault);

    uint256 public constant LISTING_DELAY = 100; // 名单改动延迟生效的块数（demo 可缩小）
    /// @notice 三段窗口，与 DrawReactive.sol 的常量必须一致；账本用它们复查回调是否真的到期
    uint256 public constant SHIP_WINDOW = 5 minutes;
    uint256 public constant RECEIVE_WINDOW = 5 minutes;
    /// @notice 第③段交报告窗口：5 分钟（给实验室足够时间把报告发上链）
    uint256 public constant REPORT_WINDOW = 5 minutes;
    /// @notice 报告正文字数上限（按 UTF-8 字节计），防超大文本把回调/查看 gas 撑爆
    uint256 public constant MAX_REPORT_BYTES = 20_000;
    /// @notice 迟到判定阈值：超时后超过这个时间才来的结算视为"故障后补扫"，走无责退款
    uint256 public constant LATE_THRESHOLD = 60 seconds;

    address public immutable OWNER;
    CaseFunding public immutable funding;

    LabInfo[] private _labs;
    mapping(address => uint256) private _labIndexPlusOne;
    mapping(uint256 => Record) private _records;
    /// @dev 每个 case 的累计故障补时（秒）。停多久补多久，叠加到各段截止时间上；
    ///      不改 shippedAt/receivedAt 这些历史时间戳，复查口径统一。
    mapping(uint256 => uint256) public compensatedPause;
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

    /// @notice 给在册实验室追加押金：不用注销重登记，任何人可代充，金额任意
    /// @dev    只收已登记且未移除的实验室，避免钱打给陌生地址后永久锁在合约里。
    function addStake(address lab_) external payable {
        if (msg.value == 0) revert EmptyTopUp();
        uint256 idx = _labIndexPlusOne[lab_];
        if (idx == 0 || !_labs[idx - 1].exists || _labs[idx - 1].removedBlock != type(uint256).max) {
            revert LabNotActiveForTopUp();
        }
        funding.addStake{value: msg.value}(lab_, msg.sender);
    }

    /// @notice 退出后取回全部剩余押金
    /// @dev    必须先 removeLab()，且等到「移除生效块 + LISTING_DELAY」之后才能取——合计约 200 块（40 分钟），
    ///         长于三段 15 分钟正常流程与 30 分钟强制作废上限，确保名下没有在途 case，防止抽走押金逃罚。
    function withdrawStake() external {
        uint256 idx = _labIndexPlusOne[msg.sender];
        if (idx == 0 || !_labs[idx - 1].exists) revert LabNotActive();
        LabInfo storage info = _labs[idx - 1];
        if (info.removedBlock == type(uint256).max) revert LabNotRemoved();
        if (block.number < info.removedBlock + LISTING_DELAY) revert WithdrawTooEarly();
        funding.withdrawStake(msg.sender, msg.sender);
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

        // 无人声明能接该档 → 自动退款（同超时退款：赏金扣 1% 抽成后退回，不罚任何人）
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
            refunded: false,
            reportText: ""
        });
        drawnCount += 1;
        _historyBySubject[subjectHash_].push(caseId_);
        emit Drawn(caseId_, subjectHash_, lab);
    }

    /// @notice 发起人点「已送达」：只认 createCase 的人，开启第②段（Reactive 收到 Shipped 后计 5 分钟）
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

    /// @notice 被抽中实验室点「已接收」：手动确认，开启第③段 5 分钟倒计时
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

    /// @notice Reactive 回调：第②段 5 分钟超时，默认已接收，开启第③段 5 分钟倒计时
    /// @dev    receivedAt_ 由 Reactive 传「应接收时刻」(shippedAt + 5 分钟)，账本与 Reactive 用同一时刻算 deadline
    function onDefaultReceived(address reactive_, uint256 caseId_, uint256 receivedAt_)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive_)
    {
        Record storage r = _records[caseId_];
        if (r.lab == address(0) || r.shippedAt == 0 || r.receivedAt != 0 || r.refunded) return;
        uint256 due = r.shippedAt + RECEIVE_WINDOW + compensatedPause[caseId_];
        // 复查确实到了第②段截止，且回调给的时刻不晚于当前（不无条件信任回调）
        if (block.timestamp < due) return;
        if (receivedAt_ > block.timestamp) return;
        // 迟到太久 = 故障后补扫：此时默认接收会把实验室拖进一个已被故障毁掉的检测窗口，
        // 改为全额无责退款、整单结束，谁都不罚。
        if (block.timestamp > due + LATE_THRESHOLD) {
            _faultRefund(caseId_, r, bytes32("late"));
            return;
        }
        r.receivedAt = receivedAt_;
        r.deadline = receivedAt_ + REPORT_WINDOW;
        emit Received(caseId_, r.receivedAt, true);
    }

    /// @notice 被抽中的实验室交报告全文：正文与指纹一起上链，指纹由合约按全文自算，公众可随时读取验证。
    ///         同时通知 Reactive 把这个 case 从超时待办划掉（靠 ReportSubmitted 事件）。
    /// @dev    trim 后算指纹，与前端 keccak256(toHex(text.trim())) 口径一致；指纹不再是调用方可指定的参数。
    function submitReport(uint256 caseId_, string calldata reportText_) external {
        if (bytes(reportText_).length == 0) revert EmptyReport();
        if (bytes(reportText_).length > MAX_REPORT_BYTES) revert ReportTooLong();
        Record storage r = _records[caseId_];
        if (r.lab == address(0)) revert CaseNotDrawn();
        if (r.receivedAt == 0) revert NotReceived(); // 必须已进入第③段（手动或默认接收）
        if (r.reportHash != bytes32(0)) revert AlreadyReported();
        if (r.refunded) revert CaseNotDrawn();
        if (msg.sender != r.lab) revert NotDrawnLab();
        if (block.timestamp > r.deadline) revert NotTimedOut();

        bytes32 hash = keccak256(_trim(bytes(reportText_)));
        r.reportText = reportText_;
        r.reportHash = hash;
        r.reportedAt = block.timestamp;
        reportedCount += 1;
        emit ReportSubmitted(caseId_, hash, r.lab);
        funding.payout(caseId_, r.lab);
    }

    /// @dev 去掉首尾空白（ASCII whitespace），与前端 String.trim() 口径一致
    function _trim(bytes memory s_) internal pure returns (bytes memory) {
        uint256 start;
        uint256 end = s_.length;
        while (start < end && _isSpace(s_[start])) start++;
        while (end > start && _isSpace(s_[end - 1])) end--;
        if (start == 0 && end == s_.length) return s_;
        bytes memory out = new bytes(end - start);
        for (uint256 i; i < end - start; i++) out[i] = s_[start + i];
        return out;
    }

    function _isSpace(bytes1 b_) internal pure returns (bool) {
        return b_ == 0x20 || b_ == 0x09 || b_ == 0x0a || b_ == 0x0d || b_ == 0x0b || b_ == 0x0c;
    }

    /// @notice 被 Reactive 的 Cron 回调：对超时且未交报告的 case 执行退款。
    ///         不无条件信任「回调到达即超时」：账本按自己记的三段时间戳复查确实到点，
    ///         防止 Lasna 侧判定出错 / 提前发回调时把钱错退错罚。
    ///         退款一律扣 1% 抽成；罚谁看 shippedAt：样品没送达 → 不罚押金；已送达（含段②兜底）→ 罚押金。
    ///         签名不加 lab 参数，省掉 Reactive 订 Drawn 事件。
    function onTimeout(address reactive_, uint256 caseId_) external onlyServiceProvider onlyCallbackSender(reactive_) {
        Record storage r = _records[caseId_];
        if (r.lab == address(0) || r.reportHash != bytes32(0) || r.refunded) return;
        CaseFunding.Case memory c = funding.getCase(caseId_);
        if (c.id == 0 || c.paid || c.refunded) return;

        uint256 due = _dueOf(caseId_, r, c);
        if (block.timestamp <= due) return;

        // 故障后补扫：超时点已过很久才来结算 → 用户没做错任何事，全额无责退款、不抽成、不罚押金
        if (block.timestamp > due + LATE_THRESHOLD) {
            _faultRefund(caseId_, r, bytes32("late"));
            return;
        }

        // 正常超时：按 shippedAt 决定罚不罚押金，走抽成口径
        r.refunded = true;
        address lab = r.lab;
        emit TimedOut(caseId_, lab);
        funding.refundTimeout(caseId_, r.shippedAt == 0 ? address(0) : lab);
    }

    /// @notice Reactive 强制作废回调：盯单超过硬上限（日志漏投/截止写错/回调失败）的怪单。
    ///         强制无责退款，不再做正常时间复查——复查会因"实际没到点"静默丢弃，钱就卡死了。
    function onForceVoid(address reactive_, uint256 caseId_) external onlyServiceProvider onlyCallbackSender(reactive_) {
        Record storage r = _records[caseId_];
        if (r.lab == address(0) || r.reportHash != bytes32(0) || r.refunded) return;
        CaseFunding.Case memory c = funding.getCase(caseId_);
        if (c.id == 0 || c.paid || c.refunded) return;
        _faultRefund(caseId_, r, bytes32("force_void"));
    }

    /// @notice 故障补时回调：Lasna 测出停摆时长 pauseSeconds，把三段截止时间整体后移。
    ///         补时只平移时间、不改变钱怎么分；owner 无法借它拿到钱或罚人。
    function onPauseCompensated(address reactive_, uint256 caseId_, uint256 pauseSeconds_)
        external
        onlyServiceProvider
        onlyCallbackSender(reactive_)
    {
        Record storage r = _records[caseId_];
        if (r.lab == address(0) || r.refunded || r.reportHash != bytes32(0)) return;
        CaseFunding.Case memory c = funding.getCase(caseId_);
        if (c.id == 0 || c.paid || c.refunded) return;
        if (pauseSeconds_ == 0 || pauseSeconds_ > 30 days) return;

        compensatedPause[caseId_] += pauseSeconds_;
        // 只平移当前待结算段的截止时间，历史时间戳保持原样
        if (r.receivedAt != 0) r.deadline += pauseSeconds_;
        emit PauseCompensated(caseId_, pauseSeconds_);
    }

    /// @dev 统一的"当前该结算的时刻"。段③的 deadline 已在补时回调里平移，不再重复加；
    ///      段①②按累计补时后移。onTimeout / forceSettle 共用，口径一致。
    function _dueOf(uint256 caseId_, Record storage r_, CaseFunding.Case memory c_) internal view returns (uint256) {
        if (r_.receivedAt != 0) return r_.deadline;
        uint256 pause = compensatedPause[caseId_];
        if (r_.shippedAt != 0) return r_.shippedAt + RECEIVE_WINDOW + REPORT_WINDOW + pause;
        return c_.fundedAt + SHIP_WINDOW + pause;
    }

    /// @dev 无责退款：全额退、不抽成、不罚押金。供 late / 强制作废 / forceSettle 故障场景复用。
    function _faultRefund(uint256 caseId_, Record storage r_, bytes32 reason_) internal {
        r_.refunded = true;
        emit FaultRefund(caseId_, reason_);
        funding.refundFault(caseId_);
    }

    /// @notice 人工兜底：Sepolia 侧结算彻底卡死时，owner 直接结算。
    /// @dev    fault=false 自带时间复查：只有确实到点才按正常口径结算，防 owner 提前把钱判给谁。
    ///         fault=true 只做无责退款（不抽成、不罚押金），不做「是否到点」复查；
    ///         owner 拿不到钱、也罚不了人，这是测试网原型留到赛后收紧的已知边界。
    function forceSettle(uint256 caseId_, bool fault_) external onlyOwner {
        Record storage r = _records[caseId_];
        if (r.lab == address(0) || r.reportHash != bytes32(0) || r.refunded) revert CaseNotDrawn();
        CaseFunding.Case memory c = funding.getCase(caseId_);
        if (c.id == 0 || c.paid || c.refunded) revert CaseNotDrawn();

        if (fault_) {
            _faultRefund(caseId_, r, bytes32("force_settle"));
        } else {
            if (block.timestamp <= _dueOf(caseId_, r, c)) revert NotTimedOut();
            r.refunded = true;
            emit TimedOut(caseId_, r.lab);
            funding.refundTimeout(caseId_, r.shippedAt == 0 ? address(0) : r.lab);
        }
        emit ForceSettled(caseId_, fault_);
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
