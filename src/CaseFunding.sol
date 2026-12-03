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
    error EmptyTopUp();
    error NothingToWithdraw();

    /// @notice 档位：单项快检 / 常规多项 / 全项检测 / demo 演示档
    /// @dev    金额为测试网微额演示值；真实项目按公开检测报价配置（见 README 定价依据）。
    ///         _tierDurations 保留占位以兼容 ABI，但新规则下倒计时由三段状态机固定为 5/5/5 分钟，不再读它。
    uint256 public constant TIER_COUNT = 4;
    uint256[4] private _tierTargets = [0.0001 ether, 0.0002 ether, 0.0003 ether, 0.0003 ether];
    uint256[4] private _tierDurations = [7 days, 10 days, 15 days, 10 minutes];
    /// @notice 实验室押金门槛：登记时最少交这么多，可以多交，也可以随时追加充值
    /// @dev    demo 微额值；真实项目应 ≥ 最高档赏金以形成有效威慑。
    ///         门槛与「每次罚多少」刻意拆成两个常量：调高门槛不改变罚款口径，也不会撞结算金额上限。
    uint256 public constant MIN_STAKE = 0.003 ether;
    /// @notice 每次超时罚没的押金（固定一份，按出资比例分给出资人），与门槛解耦
    uint256 public constant SLASH_AMOUNT = 0.0003 ether;

    /// @notice 金额上限（三道保险之一）：单次结算最多动 0.0006 ETH，累计最多 0.01 ETH
    /// @dev    单次上界 = 最高档赏金 0.0003 + 罚没押金 SLASH_AMOUNT 0.0003；fund 不超募后 raised 精确等于档位金额。
    ///         累计上界按演示 10 单 × 0.0006 取 0.01 ETH 留余量，防止异常状态下被反复提款。
    uint256 public constant MAX_PAYOUT = 0.0006 ether;
    uint256 public constant MAX_TOTAL_SETTLED = 0.01 ether;

    /// @notice 部署人抽成比例：1%（1/100）。成功结算与普通超时退款抽，故障无责退款不抽。
    /// @dev    收款地址 = OWNER（部署钱包，immutable，部署后不可改）；罚没押金不抽成，全给出资人。
    uint256 public constant FEE_DIVISOR = 100;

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
    event DeployerFee(uint256 indexed caseId, address indexed deployer, uint256 amount);
    event LabStaked(address indexed lab, uint256 amount);
    event LabStakeAdded(address indexed lab, uint256 amount, address indexed from);
    event LabStakeWithdrawn(address indexed lab, uint256 amount);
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

    /// @notice 接单资格线：账上押金至少要有这么多才能被抽中（抽签与前端押金体检都读它）
    /// @dev    与登记下限 MIN_STAKE 刻意分开：登记最少交 0.003，但每次只罚 0.0003。
    ///         资格线取 SLASH_AMOUNT，押金才能扛 10 次超时；若也取 0.003，罚一次就又失去资格。
    function stakeAmount() external pure returns (uint256) {
        return SLASH_AMOUNT;
    }

    function setLedger(address ledger_) external onlyOwner {
        if (ledger != address(0)) revert LedgerAlreadySet();
        if (ledger_ == address(0)) revert ZeroAddress();
        ledger = ledger_;
    }

    /// @dev 每次动钱前过两道金额上限；记账用上界（罚没押金按 SLASH_AMOUNT 一份计），偏保守。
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

    /// @notice 实验室登记时交押金（由 CaseLedger.registerLab 转调）：最少 MIN_STAKE，可多交
    function stakeLab(address lab_) external payable onlyLedger {
        if (msg.value < MIN_STAKE) revert BadStake();
        stakes[lab_] += msg.value;
        emit LabStaked(lab_, msg.value);
    }

    /// @notice 追加押金（由 CaseLedger.addStake 转调）：任意正整数金额，直接累加，不用注销重登记
    function addStake(address lab_, address from_) external payable onlyLedger {
        if (msg.value == 0) revert EmptyTopUp();
        stakes[lab_] += msg.value;
        emit LabStakeAdded(lab_, msg.value, from_);
    }

    /// @notice 取回押金（由 CaseLedger.withdrawStake 转调）：先清零再转账，防重入
    function withdrawStake(address lab_, address to_) external onlyLedger {
        uint256 amount = stakes[lab_];
        if (amount == 0) revert NothingToWithdraw();
        stakes[lab_] = 0;
        emit LabStakeWithdrawn(lab_, amount);
        (bool ok, ) = to_.call{value: amount}("");
        if (!ok) revert TransferFailed();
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

    /// @notice 交报告后：赏金扣 1% 抽成给部署人，其余 99% 打给实验室（押金继续锁定以保持候选资格）
    function payout(uint256 caseId_, address lab_) external onlyLedger {
        Case storage c = cases[caseId_];
        if (c.id == 0) revert CaseNotFound();
        if (!c.funded) revert CaseNotFunded();
        if (c.paid) revert AlreadyPaid();
        if (c.refunded) revert AlreadyRefunded();
        if (lab_ == address(0)) revert ZeroAddress();
        uint256 amount = c.raised;
        uint256 fee = amount / FEE_DIVISOR;
        uint256 net = amount - fee;
        _settleGuard(amount);
        c.paid = true;
        if (fee > 0) {
            emit DeployerFee(caseId_, OWNER, fee);
            (bool okFee, ) = OWNER.call{value: fee}("");
            if (!okFee) revert TransferFailed();
        }
        emit Paid(caseId_, lab_, net);
        (bool ok, ) = lab_.call{value: net}("");
        if (!ok) revert TransferFailed();
    }

    /// @notice 正常超时/无人接单退款：赏金扣 1% 抽成后按出资额退回 + 按 SLASH_AMOUNT 罚一份押金后按出资比例分
    /// @dev    出资人逐人扣 1%（contribution/100），抽成汇总一次给部署人；罚没押金不抽成。
    ///         押金门槛 MIN_STAKE 只是资格线，每次超时固定只扣 SLASH_AMOUNT 一份，多存的押金仍留在账上。
    /// @param lab_ 被罚没押金的实验室；无人接单/段①未送达时为 address(0)
    function refundTimeout(uint256 caseId_, address lab_) external onlyLedger {
        Case storage c = cases[caseId_];
        if (c.id == 0) revert CaseNotFound();
        if (!c.funded) revert CaseNotFunded();
        if (c.paid) revert AlreadyPaid();
        if (c.refunded) revert AlreadyRefunded();

        address[] storage fs = _funders[caseId_];
        if (fs.length == 0) revert NoFunder();

        uint256 bounty = c.raised;
        bool slash = lab_ != address(0) && stakes[lab_] >= SLASH_AMOUNT;
        // 退款 + 罚没分账是一次结算，按上界过单笔/累计上限
        _settleGuard(bounty + (slash ? SLASH_AMOUNT : 0));
        c.refunded = true;

        // 1) 赏金：逐人扣 1% 抽成后原路退回（退款总额 = bounty - 抽成）
        uint256 totalFee;
        uint256 totalRefund;
        for (uint256 i; i < fs.length; i++) {
            uint256 contrib = contribution[caseId_][fs[i]];
            uint256 fee = contrib / FEE_DIVISOR;
            totalFee += fee;
            totalRefund += contrib - fee;
            (bool ok, ) = fs[i].call{value: contrib - fee}("");
            if (!ok) revert TransferFailed();
        }
        if (totalFee > 0) {
            emit DeployerFee(caseId_, OWNER, totalFee);
            (bool okFee, ) = OWNER.call{value: totalFee}("");
            if (!okFee) revert TransferFailed();
        }
        emit Refunded(caseId_, totalRefund);

        // 2) 押金没收：按 SLASH_AMOUNT 固定一份，按出资占比分给出资人（不抽成）
        if (slash) {
            stakes[lab_] -= SLASH_AMOUNT;
            emit LabSlashed(lab_, SLASH_AMOUNT, caseId_);
            for (uint256 i; i < fs.length; i++) {
                uint256 share = (SLASH_AMOUNT * contribution[caseId_][fs[i]]) / bounty;
                if (share == 0) continue;
                (bool ok, ) = fs[i].call{value: share}("");
                if (!ok) revert TransferFailed();
            }
        }
    }

    /// @notice 故障无责退款：赏金 100% 原路退回，不抽成、不罚押金
    /// @dev    供 CaseLedger 的 late 迟到补扫 / 强制作废 / forceSettle 故障场景调用。
    ///         这些场景出资人和实验室都没错，平台不能从中抽成。
    function refundFault(uint256 caseId_) external onlyLedger {
        Case storage c = cases[caseId_];
        if (c.id == 0) revert CaseNotFound();
        if (!c.funded) revert CaseNotFunded();
        if (c.paid) revert AlreadyPaid();
        if (c.refunded) revert AlreadyRefunded();

        address[] storage fs = _funders[caseId_];
        if (fs.length == 0) revert NoFunder();

        uint256 bounty = c.raised;
        _settleGuard(bounty);
        c.refunded = true;
        emit Refunded(caseId_, bounty);
        for (uint256 i; i < fs.length; i++) {
            (bool ok, ) = fs[i].call{value: contribution[caseId_][fs[i]]}("");
            if (!ok) revert TransferFailed();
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
