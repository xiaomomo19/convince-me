// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import { Script, console } from "forge-std/Script.sol";
import { IPayable } from "@reactive/src/interfaces/IPayable.sol";
import { CaseFunding } from "../src/CaseFunding.sol";
import { DrawReactive } from "../src/DrawReactive.sol";
import { CaseLedger } from "../src/CaseLedger.sol";

/// @dev 四个源链/账本事件 + Cron 的 topic0。
///      Funded → 抽签+登记待办；Shipped/Received → 推进三段；ReportSubmitted → 划掉待办。
library Topics {
    uint256 internal constant FUNDED = uint256(keccak256("Funded(uint256,bytes32,uint8,uint256,uint256)"));
    uint256 internal constant REPORTED = uint256(keccak256("ReportSubmitted(uint256,bytes32,address)"));
    uint256 internal constant SHIPPED = uint256(keccak256("Shipped(uint256,uint256)"));
    uint256 internal constant RECEIVED = uint256(keccak256("Received(uint256,uint256,bool)"));
    /// @dev Cron10 ≈ 10 秒一个 tick（演示用；真实部署可换 Cron100/Cron1000）
    uint256 internal constant CRON10 = 0x04463f7c1651e6b9774d7f85c85bb94654e3c46ca79b0c16fb16d4183307b687;
}

/// 第 1 步：Sepolia 部署众筹 + 资金托管合约
///   forge script script/Deploy.s.sol:DeployFunding --rpc-url $SEPOLIA_RPC_URL --broadcast
contract DeployFunding is Script {
    function run() external {
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        CaseFunding f = new CaseFunding();
        vm.stopBroadcast();
        console.log("FUNDING_ADDR=", address(f));
        console.log("FUNDED_TOPIC0=", Topics.FUNDED);
        console.log("REPORTED_TOPIC0=", Topics.REPORTED);
        console.log("SHIPPED_TOPIC0=", Topics.SHIPPED);
        console.log("RECEIVED_TOPIC0=", Topics.RECEIVED);
    }
}

/// 第 2 步：Lasna 部署抽签 + 超时扫描 Reactive（带 lREACT 预付款）
///   forge script script/Deploy.s.sol:DeployDraw --rpc-url $LASNA_RPC_URL --broadcast
contract DeployDraw is Script {
    function run() external {
        uint256 originChain = vm.envUint("ORIGIN_CHAIN_ID");       // 11155111
        address funding = vm.envAddress("FUNDING_ADDR");
        uint256 destChain = vm.envUint("DEST_CHAIN_ID");           // 11155111
        uint256 fund = vm.envOr("REACTIVE_FUND", uint256(0.5 ether)); // lREACT 预付，Cron 按需订、有 case 才烧
        // topic0 走 .env 可配置 + 默认值兜底：不填也能跑，填了以 .env 为准
        uint256 fundedTopic = vm.envOr("FUNDED_TOPIC0", Topics.FUNDED);
        uint256 reportTopic = vm.envOr("REPORTED_TOPIC0", Topics.REPORTED);
        uint256 shippedTopic = vm.envOr("SHIPPED_TOPIC0", Topics.SHIPPED);
        uint256 receivedTopic = vm.envOr("RECEIVED_TOPIC0", Topics.RECEIVED);

        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        DrawReactive r = new DrawReactive{ value: fund }(
            originChain, funding, fundedTopic,
            reportTopic, shippedTopic, receivedTopic, Topics.CRON10, destChain
        );
        vm.stopBroadcast();
        console.log("DRAW_REACTIVE_ADDR=", address(r));
        console.log("CRON_TOPIC0=", Topics.CRON10);
    }
}

/// 第 3 步：Sepolia 部署账本合约（带 ETH 付回调 gas）
///   forge script script/Deploy.s.sol:DeployLedger --rpc-url $SEPOLIA_RPC_URL --broadcast
contract DeployLedger is Script {
    function run() external {
        address proxy = vm.envAddress("CALLBACK_PROXY");
        address reactive = vm.envAddress("DRAW_REACTIVE_ADDR");
        address funding = vm.envAddress("FUNDING_ADDR");
        uint256 fund = vm.envOr("CALLBACK_FUND", uint256(0.002 ether));

        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        CaseLedger c = new CaseLedger{ value: fund }(IPayable(payable(proxy)), reactive, funding);
        // 把账本设进众筹合约，赏金/退款才能由它划转
        CaseFunding(funding).setLedger(address(c));
        vm.stopBroadcast();
        console.log("LEDGER_ADDR=", address(c));
        console.log("ledger set on funding");
    }
}

/// 第 4 步：回 Lasna 绑定回调地址 + 补订 ReportSubmitted 事件
///   forge script script/Deploy.s.sol:SetRecipient --rpc-url $LASNA_RPC_URL --broadcast
contract SetRecipient is Script {
    function run() external {
        address reactive = vm.envAddress("DRAW_REACTIVE_ADDR");
        address ledger = vm.envAddress("LEDGER_ADDR");
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        DrawReactive(payable(reactive)).setRecipient(ledger);      // 回调打到账本
        DrawReactive(payable(reactive)).setReportContract(ledger); // 补订 ReportSubmitted 划待办
        vm.stopBroadcast();
        console.log("recipient + report contract set");
    }
}

/// 第 5 步（可选）：实验室自行登记质押 + 声明可接档位（每个实验室各自调，私钥各自持有）
///   tierMask：bit0 单项 / bit1 常规 / bit2 全项 / bit3 演示档；全接 = 15
///   forge script script/Deploy.s.sol:RegisterLab --rpc-url $SEPOLIA_RPC_URL --broadcast
///   ⚠️ 登记后延迟 100 区块才生效，已发起的 case 快照不受影响
contract RegisterLab is Script {
    function run() external {
        address ledger = vm.envAddress("LEDGER_ADDR");
        uint8 tierMask = uint8(vm.envOr("LAB_TIER_MASK", uint256(15)));
        // 登记要交的是「登记下限」MIN_STAKE（0.003 ETH）；stakeAmount() 是接单资格线（0.0003），
        // 拿它当登记金额会 revert BadStake。
        uint256 stake = CaseFunding(vm.envAddress("FUNDING_ADDR")).MIN_STAKE();
        vm.startBroadcast(vm.envUint("PRIVATE_KEY")); // 用实验室自己的私钥
        CaseLedger(payable(ledger)).registerLab{ value: stake }(tierMask);
        vm.stopBroadcast();
        console.log("lab registered; effective after 100 blocks");
    }
}
