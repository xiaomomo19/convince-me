// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { IReactive } from "@reactive/src/interfaces/IReactive.sol";
import { ISystemContract } from "@reactive/src/interfaces/ISystemContract.sol";
import { AbstractReactive } from "@reactive/src/base/AbstractReactive.sol";

/// @title DrawReactive — 抽签 + 三段超时扫描合约（部署在 Lasna）
/// @notice 订阅四类事件：
///         ① CaseFunding.Funded         → 伪随机产种子、回调目标链抽实验室；登记待办 phase=①，订 Cron
///         ② CaseLedger.Shipped         → 待办推进到 phase=②（5 分钟内要接收）
///         ③ CaseLedger.Received        → 待办推进到 phase=③（5 分钟内要交报告）
///         ④ CaseLedger.ReportSubmitted → 交了报告，划掉待办
///         Cron tick：按当前 phase 判断超时——①扣 1% 抽成后退款、不罚押金；②默认接收并推进到③；③扣 1% 抽成后退款 + 罚押金。
///         待办清空即退订 Cron：有事才订、完事就退，杜绝部署即空转烧钱。
/// @dev    伪随机：事件 txHash + Lasna 块号 + caseId 混合，公开可查但非密码学安全（demo 边界）。
contract DrawReactive is AbstractReactive {
    error NotOwner();
    error ZeroAddress();
    error AlreadySet();
    error NoSavedCallback();

    event Drawn(uint256 indexed caseId, uint256 seed);
    event WatchAdded(uint256 indexed caseId, uint8 phase, uint256 deadline);
    event PhaseAdvanced(uint256 indexed caseId, uint8 phase, uint256 deadline);
    event WatchCleared(uint256 indexed caseId);
    event TimedOutFired(uint256 indexed caseId);
    event DefaultReceivedFired(uint256 indexed caseId);
    event Skipped(uint256 indexed caseId, bytes32 reason);
    event WatchAborted(uint256 indexed caseId, uint8 phase);
    event EmergencyUnsubscribed();
    event CallbackRetried(uint256 indexed caseId);
    event PauseMeasured(uint256 seconds_, uint256 caseCount);

    /// @dev Cron 事件由 Lasna 系统地址发出（不是 0x8888…8888 那个订阅/付费合约）
    address public constant CRON_SOURCE = 0x0000000000000000000000000000000000fffFfF;

    /// @dev 三段时长（demo 固定值）：待送达 5 分钟 / 待接收 5 分钟 / 待交报告 5 分钟
    uint256 public constant SHIP_WINDOW = 5 minutes;
    uint256 public constant RECEIVE_WINDOW = 5 minutes;
    uint256 public constant REPORT_WINDOW = 5 minutes;

    /// @notice 单笔待办硬上限：正常一单最长 15 分钟（5+5+5），超过 30 分钟还没结束一定是异常
    ///         （例如 deadline 被写错、日志漏投），强制结算并划掉，避免 Cron 无限期空转烧钱。
    ///         ⚠️ 必须大于三段总时长，否则正常单没跑完就会被当成怪单强制作废。
    uint256 public constant MAX_WATCH = 30 minutes;

    uint8 public constant PHASE_SHIPPING = 1;  // 待送达：5 分钟内点「已送达」
    uint8 public constant PHASE_RECEIVING = 2; // 待接收：5 分钟内点「已接收」
    uint8 public constant PHASE_REPORTING = 3; // 待交报告：5 分钟内交报告

    address public immutable OWNER;
    uint256 public immutable ORIGIN_CHAIN_ID;
    address public immutable ORIGIN_CONTRACT;
    uint256 public immutable ORIGIN_TOPIC_0;   // Funded
    uint256 public immutable REPORT_TOPIC_0;   // ReportSubmitted
    uint256 public immutable SHIPPED_TOPIC_0;  // Shipped
    uint256 public immutable RECEIVED_TOPIC_0; // Received
    uint256 public immutable CRON_CHAIN_ID;    // 订/退 Cron 用同一条链，参数须完全一致
    uint256 public immutable CRON_TOPIC_0;
    uint256 public immutable DEST_CHAIN_ID;
    uint64 public constant CALLBACK_GAS_LIMIT = 1_500_000;

    /// @dev 部署顺序：本合约先于 CaseLedger，构造时拿不到其地址，故用 setter 事后绑定
    address public reportContract;  // CaseLedger（Sepolia）
    address public recipient;

    /// @notice 超时待办表：caseId => 当前截止时间（0 表示已划掉/不存在）
    mapping(uint256 => uint256) public watchDeadline;
    mapping(uint256 => uint8) public watchPhase;
    mapping(uint256 => uint256) public watchShippedAt;
    /// @dev 每个 case 各自的看护起点，硬上限按单计（多单并存时不互相误杀）
    mapping(uint256 => uint256) public watchStartedAt;
    uint256[] private _watchList;
    uint256 public cronTickCount;
    uint256 public abortedCount;

    /// @notice 上次 tick 的时间戳（健康信号：前端/运维一眼看出停了多久）
    uint256 public lastTickAt;
    /// @dev 每个 case 最后一次发出的回调 payload 存底，供 retryCallback 重发（清待办后仍可查）
    mapping(uint256 => bytes) private _savedPayload;
    /// @dev caseId 在 _watchList 中的位置，供 swap-and-pop（O(1) 删除，避免只置 0 不收缩导致 gas 无限涨）
    mapping(uint256 => uint256) private _watchIndexPlusOne;

    /// @notice Cron 订阅标志 + 在跑的 case 数：待办从空变非空时订，从非空变空时退
    bool public cronSubscribed;
    uint256 public activeCases;

    /// @notice 暂停开关：Cron 每个 tick 都收费，可随时停掉扫描
    bool public paused;

    modifier onlyOwner() {
        if (msg.sender != OWNER) revert NotOwner();
        _;
    }

    /// @param originChainId_  源链 chainId（Sepolia = 11155111）
    /// @param originContract_ 源链 CaseFunding 地址
    /// @param originTopic0_   Funded 的 topic0
    /// @param reportTopic0_   ReportSubmitted 的 topic0
    /// @param shippedTopic0_  Shipped 的 topic0
    /// @param receivedTopic0_ Received 的 topic0
    /// @param cronTopic0_     Cron topic0（如 Cron10）
    /// @param destChainId_    目标链 chainId（Sepolia）
    constructor(
        uint256 originChainId_,
        address originContract_,
        uint256 originTopic0_,
        uint256 reportTopic0_,
        uint256 shippedTopic0_,
        uint256 receivedTopic0_,
        uint256 cronTopic0_,
        uint256 destChainId_
    ) payable {
        if (originContract_ == address(0)) revert ZeroAddress();
        OWNER = msg.sender;
        ORIGIN_CHAIN_ID = originChainId_;
        ORIGIN_CONTRACT = originContract_;
        ORIGIN_TOPIC_0 = originTopic0_;
        REPORT_TOPIC_0 = reportTopic0_;
        SHIPPED_TOPIC_0 = shippedTopic0_;
        RECEIVED_TOPIC_0 = receivedTopic0_;
        CRON_CHAIN_ID = block.chainid;
        CRON_TOPIC_0 = cronTopic0_;
        DEST_CHAIN_ID = destChainId_;

        // 只订 Funded：抽签 + 登记待办。Cron 不在这里订，等第一个 case 来才订。
        SYSTEM.subscribe(originChainId_, originContract_, originTopic0_, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        // 账本三个事件（ReportSubmitted / Shipped / Received）在 setReportContract 后补订。
    }

    /// @notice 绑定 CaseLedger 地址并补订账本三个事件（部署顺序所限，构造后调用一次）
    function setReportContract(address reportContract_) external onlyOwner {
        if (reportContract_ == address(0)) revert ZeroAddress();
        if (reportContract != address(0)) revert AlreadySet();
        reportContract = reportContract_;
        SYSTEM.subscribe(DEST_CHAIN_ID, reportContract_, REPORT_TOPIC_0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        SYSTEM.subscribe(DEST_CHAIN_ID, reportContract_, SHIPPED_TOPIC_0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        SYSTEM.subscribe(DEST_CHAIN_ID, reportContract_, RECEIVED_TOPIC_0, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
    }

    function setRecipient(address recipient_) external onlyOwner {
        if (recipient_ == address(0)) revert ZeroAddress();
        recipient = recipient_;
    }

    /// @dev 暂停只让扫描逻辑空转，并不退订：Reactive 按每次事件投递收费，
    ///      paused 的 tick 照样扣 lREACT。要真正止住扣费必须退订（见 emergencyUnsubscribe）。
    function setPaused(bool paused_) external onlyOwner {
        paused = paused_;
    }

    /// @notice owner 一键止损：不依赖 Cron tick，直接退订 Cron。
    /// @dev    欠费时 tick 不再投递，「下次 tick 再退订」永远执行不了，所以必须留一条人工通道。
    function emergencyUnsubscribe() external onlyOwner {
        _ensureCronUnsubscribed();
        emit EmergencyUnsubscribed();
    }

    /// @notice 补救通道：任何人可喊，把某个 case 最后一次的回调重发一次。
    /// @dev    只重发通知、不改变钱怎么分——账本侧照常做时间复查、幂等挡重复结算。
    ///         需要有人发现卡单、并付 Lasna gas + 合约余额里的 lREACT。
    function retryCallback(uint256 caseId_) external {
        bytes memory payload = _savedPayload[caseId_];
        if (payload.length == 0) revert NoSavedCallback();
        _requestCallback(payload);
        emit CallbackRetried(caseId_);
    }

    /// @dev 存底并发回调：发之前先记下 payload，供重试时翻出来重发
    function _requestCallbackSaved(uint256 caseId_, bytes memory payload) internal {
        _savedPayload[caseId_] = payload;
        _requestCallback(payload);
    }

    function watchList() external view returns (uint256[] memory) {
        return _watchList;
    }

    /// @inheritdoc IReactive
    function react(LogRecord calldata log_) external onlySystem {
        if (recipient == address(0)) return;

        if (log_.topic0 == ORIGIN_TOPIC_0 && log_.contractAddress == ORIGIN_CONTRACT) {
            _onFunded(log_);
        } else if (log_.contractAddress == reportContract) {
            if (log_.topic0 == REPORT_TOPIC_0) {
                _onReported(log_);
            } else if (log_.topic0 == SHIPPED_TOPIC_0) {
                _onShipped(log_);
            } else if (log_.topic0 == RECEIVED_TOPIC_0) {
                _onReceived(log_);
            }
        } else if (log_.topic0 == CRON_TOPIC_0 && log_.contractAddress == CRON_SOURCE) {
            _onCron();
        }
        // 其他事件用 return 过滤，不 revert（revert 照样收费）
    }

    /// @dev Funded：产出随机种子回调抽签；登记待办 phase=①（5 分钟），并从这里开始订 Cron
    function _onFunded(LogRecord calldata log_) internal {
        uint256 caseId = log_.topic1;
        bytes32 subjectHash = bytes32(log_.topic2);
        uint8 tier = uint8(log_.topic3);
        if (caseId == 0 || watchDeadline[caseId] != 0) {
            emit Skipped(caseId, bytes32("dup"));
            return;
        }
        if (tier > 3) return; // 非法档位过滤（不 revert，revert 照样收费）

        // 第①段：用事件里带的 fundedAt（源链时间戳）+ 5 分钟。
        // ⚠️ Funded 的 data = abi.encode(total, fundedAt) 两个 uint256。曾误按单值解码，
        //    把 total=3e14 wei 当成时间戳 → deadline 变公元 950 万年 → 段①永不超时、
        //    待办永不清除、Cron 永不退订。这里取第二个词，并校验时间合理性挡住同类错误。
        (uint256 total, uint256 fundedAt) = abi.decode(log_.data, (uint256, uint256));
        if (
            total == 0 || fundedAt == 0 ||
            fundedAt > block.timestamp + 1 days ||
            fundedAt + 1 days < block.timestamp
        ) {
            emit Skipped(caseId, bytes32("badtime"));
            return;
        }
        uint256 deadline = fundedAt + SHIP_WINDOW;

        watchDeadline[caseId] = deadline;
        watchStartedAt[caseId] = block.timestamp;
        watchPhase[caseId] = PHASE_SHIPPING;
        watchShippedAt[caseId] = 0;
        _watchIndexPlusOne[caseId] = _watchList.length + 1;
        _watchList.push(caseId);
        activeCases += 1;
        _ensureCronSubscribed();
        emit WatchAdded(caseId, PHASE_SHIPPING, deadline);

        uint256 seed = uint256(keccak256(abi.encode(log_.txHash, block.number, caseId)));
        emit Drawn(caseId, seed);

        bytes memory payload = abi.encodeWithSignature(
            "onDrawn(address,uint256,bytes32,uint256,uint256)",
            address(0), caseId, subjectHash, seed, log_.txHash
        );
        _requestCallbackSaved(caseId, payload);
    }

    /// @dev Shipped：发起人点了已送达，待办推进到 phase=②（5 分钟内要接收）
    function _onShipped(LogRecord calldata log_) internal {
        uint256 caseId = log_.topic1;
        if (watchDeadline[caseId] == 0 || watchPhase[caseId] != PHASE_SHIPPING) return;
        uint256 shippedAt = abi.decode(log_.data, (uint256));
        watchShippedAt[caseId] = shippedAt;
        watchPhase[caseId] = PHASE_RECEIVING;
        watchDeadline[caseId] = shippedAt + RECEIVE_WINDOW;
        emit PhaseAdvanced(caseId, PHASE_RECEIVING, watchDeadline[caseId]);
    }

    /// @dev Received：实验室接收（手动或默认），待办推进到 phase=③（5 分钟内要交报告）
    function _onReceived(LogRecord calldata log_) internal {
        uint256 caseId = log_.topic1;
        if (watchDeadline[caseId] == 0) return;
        if (watchPhase[caseId] != PHASE_RECEIVING && watchPhase[caseId] != PHASE_REPORTING) return;
        (uint256 receivedAt, ) = abi.decode(log_.data, (uint256, bool));
        watchPhase[caseId] = PHASE_REPORTING;
        watchDeadline[caseId] = receivedAt + REPORT_WINDOW;
        emit PhaseAdvanced(caseId, PHASE_REPORTING, watchDeadline[caseId]);
    }

    /// @dev ReportSubmitted：交了报告，划掉待办（不产生回调，省 lREACT）
    function _onReported(LogRecord calldata log_) internal {
        uint256 caseId = log_.topic1;
        if (watchDeadline[caseId] == 0) return;
        _clearWatch(caseId);
    }

    /// @notice 正常 tick 间隔上限：Cron10 约 10.9 秒，超过 30 秒没 tick 视为停摆过
    uint256 public constant NORMAL_TICK_GAP = 30 seconds;

    /// @dev Cron tick：扫待办表，按当前阶段判断超时；paused 时退订止损
    function _onCron() internal {
        cronTickCount += 1;
        uint256 tickNow = block.timestamp;
        // 自愈：清单空了却还在收 tick → 立刻退订，别白扣钱
        if (activeCases == 0) {
            lastTickAt = tickNow;
            _ensureCronUnsubscribed();
            return;
        }
        // paused 时不扫，直接退订——空转照扣 lREACT，退订才是真止损
        if (paused) {
            lastTickAt = tickNow;
            _ensureCronUnsubscribed();
            return;
        }

        // 测停摆：上次 tick 距今超过正常间隔 → 这段空档算故障，通知账本给在跑的 case 补时
        uint256 pauseGap;
        if (lastTickAt != 0 && tickNow > lastTickAt + NORMAL_TICK_GAP) {
            pauseGap = tickNow - lastTickAt;
        }
        lastTickAt = tickNow;

        // 倒序遍历，配合 swap-and-pop 删除时不会跳过元素
        uint256 n = _watchList.length;
        for (uint256 i = n; i > 0; i--) {
            uint256 caseId = _watchList[i - 1];
            uint256 deadline = watchDeadline[caseId];
            if (deadline == 0) continue;              // 已划掉

            // 硬上限：一单正常最长 15 分钟（5+5+5），超过 30 分钟还挂在清单上 = 异常（日志漏投 / deadline 写错）。
            // 改发专门的「强制作废」回调：账本收到直接无责退款，不再做时间复查（复查会静默丢弃）。
            if (watchStartedAt[caseId] != 0 && tickNow > watchStartedAt[caseId] + MAX_WATCH) {
                abortedCount += 1;
                emit WatchAborted(caseId, watchPhase[caseId]);
                _requestCallbackSaved(caseId, abi.encodeWithSignature(
                    "onForceVoid(address,uint256)",
                    address(0), caseId
                ));
                _clearWatch(caseId);
                continue;
            }

            // 故障补时 vs 超时结算，互斥：停摆期间不算时间，先把截止后移让 case 继续跑；
            // 只有"补时也救不回来"（停摆前就早超时）才结算，账本会因迟到走无责退款。
            uint256 effectiveDeadline = deadline + pauseGap;
            if (pauseGap > 0 && tickNow <= effectiveDeadline) {
                // 补时后还没到点：只发补时回调平移账本截止时间，本轮不结算
                _requestCallbackSaved(caseId, abi.encodeWithSignature(
                    "onPauseCompensated(address,uint256,uint256)",
                    address(0), caseId, pauseGap
                ));
                emit PauseMeasured(pauseGap, activeCases);
                watchDeadline[caseId] = effectiveDeadline;
                continue;
            }
            if (tickNow <= effectiveDeadline) continue; // 没停摆且还没到点

            uint8 phase = watchPhase[caseId];
            if (phase == PHASE_RECEIVING) {
                // 段②超时：默认已接收，推进到段③，不划掉待办。
                // 传给账本的 receivedAt = 应接收时刻 = shippedAt + 5 分钟 = deadline，两边算同一时刻。
                uint256 receivedAt = deadline;
                watchPhase[caseId] = PHASE_REPORTING;
                watchDeadline[caseId] = receivedAt + REPORT_WINDOW;
                emit DefaultReceivedFired(caseId);
                emit PhaseAdvanced(caseId, PHASE_REPORTING, watchDeadline[caseId]);
                _requestCallbackSaved(caseId, abi.encodeWithSignature(
                    "onDefaultReceived(address,uint256,uint256)",
                    address(0), caseId, receivedAt
                ));
            } else {
                // 段①（没送达）或段③（没交报告）超时：退款，划掉待办。
                // 账本看 receivedAt 自判罚谁：段①不罚、段③罚押金；迟到太久会走无责退款。
                emit TimedOutFired(caseId);
                _requestCallbackSaved(caseId, abi.encodeWithSignature(
                    "onTimeout(address,uint256)",
                    address(0), caseId
                ));
                _clearWatch(caseId);
            }
        }
    }

    /// @dev 划掉待办：swap-and-pop 真正收缩数组（旧版只置 deadline=0，数组只增不减、单多则 tick gas 无限涨）
    function _clearWatch(uint256 caseId) internal {
        if (watchDeadline[caseId] == 0) return;
        uint256 pos = _watchIndexPlusOne[caseId];
        if (pos != 0) {
            uint256 idx = pos - 1;
            uint256 lastIdx = _watchList.length - 1;
            if (idx != lastIdx) {
                uint256 moved = _watchList[lastIdx];
                _watchList[idx] = moved;
                _watchIndexPlusOne[moved] = pos; // 搬过来的元素更新索引
            }
            _watchList.pop();
            _watchIndexPlusOne[caseId] = 0;
        }
        watchDeadline[caseId] = 0;
        watchPhase[caseId] = 0;
        watchStartedAt[caseId] = 0;
        if (activeCases > 0) activeCases -= 1;
        emit WatchCleared(caseId);
        if (activeCases == 0) _ensureCronUnsubscribed();
    }

    /// @dev 待办从空变非空时订 Cron（幂等）
    function _ensureCronSubscribed() internal {
        if (cronSubscribed) return;
        SYSTEM.subscribe(
            CRON_CHAIN_ID, CRON_SOURCE, CRON_TOPIC_0,
            REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE
        );
        cronSubscribed = true;
    }

    /// @dev 待办从非空变空时退订 Cron（幂等）。六参数须与订阅时完全一致。
    function _ensureCronUnsubscribed() internal {
        if (!cronSubscribed) return;
        SYSTEM.unsubscribe(
            CRON_CHAIN_ID, CRON_SOURCE, CRON_TOPIC_0,
            REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE
        );
        cronSubscribed = false;
    }

    function _requestCallback(bytes memory payload) internal {
        SYSTEM.requestCallbackV_1_0(
            ISystemContract.CallbackConfiguration_V_1_0({
                chainId: DEST_CHAIN_ID,
                recipient: recipient,
                gasLimit: CALLBACK_GAS_LIMIT,
                payload: payload
            })
        );
    }
}
