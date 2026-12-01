// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

/// @title CaseFunding — 源链（Sepolia）众筹 + 资金托管合约
/// @notice 任何人按档位发起复检、任何人凑钱；达标发 Funded 事件触发 Reactive 抽签。
///         赏金与实验室押金都托管在本合约，交报告付款、超时按比例退款都在这里执行。
/// @dev    demo 简化：不做资质认证、不做链下采样、不做实物保管链。资金用本链原生币（ETH）。
contract CaseFunding {
    error ZeroTarget();
    error EmptySubject();
    error BadTier();
    error CaseNotFound();
    error CaseClosed();
    error AlreadyFunded();
    error AlreadyPaid();
    error AlreadyRefunded();
    error CaseNotFunded();
    error OnlyLedger();
    error ZeroAddress();
    error TransferFailed();
    error BadStake();
    error NoFunder();
    error NotCreator();
    error NotOwner();
    error LedgerAlreadySet();
    error OverFund();
    error PayoutCapExceeded();
    error SettlementCapExceeded();

    /// @notice 档位：单项快检 / 常规多项 / 全项检测 / demo 演示档
    /// @dev    金额为测试网微额演示值；真实项目按公开检测报价配置（见 README 定价依据）。
    ///         _tierDurations 保留占位以兼容 ABI，但新规则下倒计时由三段状态机固定为 2/2/1 分钟，不再读它。
    uint256 public constant TIER_COUNT = 4;
    uint256[4] private _tierTargets = [0.0001 ether, 0.0002 ether, 0.0003 ether, 0.0003 ether];
    uint256[4] private _tierDurations = [7 days, 10 days, 15 days, 10 minutes];
    /// @notice 实验室固定押金（登记时交一次，覆盖所有档位）
    /// @dev    demo 微额值；真实项目应 ≥ 最高档赏金以形成有效威慑
    uint256 public constant STAKE = 0.0003 ether;

    /// @notice 金额上限（三道保险之一）：单次结算最多动 0.0006 ETH，累计最多 0.01 ETH
    /// @dev    单次上界 = 最高档赏金 0.0003 + 罚没押金 0.0003；fund 不超募后 raised 精确等于档位金额。
    ///         累计上界按演示 10 单 × 0.0006 取 0.01 ETH 留余量，防止异常状态下被反复提款。
    uint256 public constant MAX_PAYOUT = 0.0006 ether;
    uint256 public constant MAX_TOTAL_SETTLED = 0.01 ether;

    struct Case {
        uint256 id;
        address creator;   // 发起人：新规则下「已送达」只认这个人（出资人可以是任意地址）
        bytes32 subjectHash;
        string subject;
        uint8 tier;
        uint256 target;
        uint256 raised;
        uint256 snapshotBlock; // 发起时的块号——名单快照就靠它（配合实验室的登记/移除块号判断）
        uint256 fundedAt;
        bool funded;
        bool paid;
        bool refunded;
    }

    event CaseCreated(uint256 indexed caseId, bytes32 indexed subjectHash, uint8 tier, uint256 target);
    /// @notice topic1=caseId, topic2=subjectHash, topic3=tier；data 里放 fundedAt（时间戳）
    event Funded(uint256 indexed caseId, bytes32 indexed subjectHash, uint8 indexed tier, uint256 total, uint256 fundedAt);
    event Paid(uint256 indexed caseId, address indexed lab, uint256 amount);
    event Refunded(uint256 indexed caseId, uint256 total);
    event LabStaked(address indexed lab, uint256 amount);
    event LabSlashed(address indexed lab, uint256 amount, uint256 indexed caseId);

    uint256 public nextCaseId = 1;
    mapping(uint256 => Case) public cases;
    mapping(uint256 => mapping(address => uint256)) public contribution;
    mapping(uint256 => address[]) private _funders;
    mapping(address => uint256) public stakes;

    address public ledger;

    /// @notice 部署者。setLedger 是「把两个合约接起来」的一次性开关，必须只允许部署者按，
    ///         否则部署第 1 步和第 3 步之间任何人都能抢跑，把资金池绑到自己的假账本上。
    address public immutable OWNER;

    /// @notice 累计已结算金额（打款 + 退款 + 罚没分账），供累计上限检查
    uint256 public totalSettled;

    constructor() {
        OWNER = msg.sender;
    }

    modifier onlyLedger() {
        if (msg.sender != ledger) revert OnlyLedger();
        _;
    }

    modifier onlyOwner() {
        if (msg.sender != OWNER) revert NotOwner();
        _;
    }

    function stakeAmount() external pure returns (uint256) {
        return STAKE;
    }

    function setLedger(address ledger_) external onlyOwner {
        if (ledger != address(0)) revert LedgerAlreadySet();
        if (ledger_ == address(0)) revert ZeroAddress();
        ledger = ledger_;
    }

    /// @dev 每次动钱前过两道金额上限；记账用上界（罚没押金按 STAKE 全额计），偏保守。
    function _settleGuard(uint256 amount_) internal {
        if (amount_ > MAX_PAYOUT) revert PayoutCapExceeded();
        if (totalSettled + amount_ > MAX_TOTAL_SETTLED) revert SettlementCapExceeded();
        totalSettled += amount_;
    }

    function tierTarget(uint8 tier_) external view returns (uint256) {
        if (tier_ >= 4) revert BadTier();
        return _tierTargets[tier_];
    }

    function tierDuration(uint8 tier_) external view returns (uint256) {
        if (tier_ >= 4) revert BadTier();
        return _tierDurations[tier_];
    }

    /// @notice 实验室登记时交押金（由 CaseLedger.registerLab 转调）
    function stakeLab(address lab_) external payable onlyLedger {
        if (msg.value != STAKE) revert BadStake();
        stakes[lab_] += msg.value;
        emit LabStaked(lab_, msg.value);
    }

    /// @notice 发起一次复检：只选档位，金额由档位自动带出，不能自填
    function createCase(string calldata subject_, uint8 tier_) external returns (uint256 id) {
        if (bytes(subject_).length == 0) revert EmptySubject();
        if (tier_ >= TIER_COUNT) revert BadTier();
        uint256 target = _tierTargets[tier_];
        id = nextCaseId++;
        bytes32 subjectHash = keccak256(bytes(subject_));
        cases[id] = Case({
            id: id,
            creator: msg.sender,
            subjectHash: subjectHash,
            subject: subject_,
            tier: tier_,
            target: target,
            raised: 0,
            snapshotBlock: block.number,
            fundedAt: 0,
            funded: false,
            paid: false,
            refunded: false
        });
        emit CaseCreated(id, subjectHash, tier_, target);
    }

    /// @notice 凑钱；达标瞬间发出一次 Funded（之后不再发）
    function fund(uint256 caseId_) external payable {
        Case storage c = cases[caseId_];
        if (c.id == 0) revert CaseNotFound();
        if (c.funded) revert CaseClosed();
        // 不允许超募：凑够档位金额就停，避免 payout 一次转走远超档位的钱
        if (msg.value > c.target - c.raised) revert OverFund();
        c.raised += msg.value;
        if (contribution[caseId_][msg.sender] == 0) _funders[caseId_].push(msg.sender);
        contribution[caseId_][msg.sender] += msg.value;
        if (c.raised >= c.target) {
            c.funded = true;
            c.fundedAt = block.timestamp;
            emit Funded(caseId_, c.subjectHash, c.tier, c.raised, c.fundedAt);
        }
    }

    /// @notice 交报告后：把赏金打给实验室（押金继续锁定以保持候选资格）
    function payout(uint256 caseId_, address lab_) external onlyLedger {
        Case storage c = cases[caseId_];
        if (c.id == 0) revert CaseNotFound();
        if (!c.funded) revert CaseNotFunded();
        if (c.paid) revert AlreadyPaid();
        if (c.refunded) revert AlreadyRefunded();
        if (lab_ == address(0)) revert ZeroAddress();
        uint256 amount = c.raised;
        _settleGuard(amount);
        c.paid = true;
        emit Paid(caseId_, lab_, amount);
        (bool ok, ) = lab_.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    /// @notice 超时/无人接单后：赏金原路按出资比例退回 + 押金没收后按出资比例分
    /// @param lab_ 被罚没押金的实验室；无人接单时为 address(0)
    function refundTimeout(uint256 caseId_, address lab_) external onlyLedger {
        Case storage c = cases[caseId_];
        if (c.id == 0) revert CaseNotFound();
        if (!c.funded) revert CaseNotFunded();
        if (c.paid) revert AlreadyPaid();
        if (c.refunded) revert AlreadyRefunded();

        address[] storage fs = _funders[caseId_];
        if (fs.length == 0) revert NoFunder();

        uint256 bounty = c.raised;
        bool slash = lab_ != address(0) && stakes[lab_] >= STAKE;
        // 退款 + 罚没分账是一次结算，按上界过单笔/累计上限
        _settleGuard(bounty + (slash ? STAKE : 0));
        c.refunded = true;

        // 1) 赏金：原路退回（各人拿回自己的出资，天然按出资比例）
        emit Refunded(caseId_, bounty);
        for (uint256 i; i < fs.length; i++) {
            (bool ok, ) = fs[i].call{value: contribution[caseId_][fs[i]]}("");
            if (!ok) revert TransferFailed();
        }

        // 2) 押金没收：按出资占比分给出资人
        if (slash) {
            stakes[lab_] -= STAKE;
            emit LabSlashed(lab_, STAKE, caseId_);
            for (uint256 i; i < fs.length; i++) {
                uint256 share = (STAKE * contribution[caseId_][fs[i]]) / bounty;
                if (share == 0) continue;
                (bool ok, ) = fs[i].call{value: share}("");
                if (!ok) revert TransferFailed();
            }
        }
    }

    function getCase(uint256 caseId_) external view returns (Case memory) {
        return cases[caseId_];
    }

    function fundersOf(uint256 caseId_) external view returns (address[] memory) {
        return _funders[caseId_];
    }

    function funderCount(uint256 caseId_) external view returns (uint256) {
        return _funders[caseId_].length;
    }
}
