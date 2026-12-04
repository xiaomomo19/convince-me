# Operations and Reproduction Guide

> **English** · [中文](RUNBOOK.zh.md)

> Deep-dive appendix to the [README](../README.md): how to recover from failures, the five deployment steps, what the 81 tests cover, and how to run the demo. On-chain addresses and hashes are in [ONCHAIN.md](ONCHAIN.md); rules and limitations in [RULES.md](RULES.md).

---

## When Things Go Wrong

**Running out of balance stops the system, but it does not recover by itself.** Every Reactive Cron tick costs lREACT. When the system contract's recorded debt `debt(DrawReactive)` exceeds the contract balance, the network **silently pauses delivery** — `react()` stops firing and charging stops too — but `cronSubscribed` inside the contract still reads `true`, which looks like "still subscribed". Don't trust that flag. The contract now exposes `lastTickAt`, so the front end / operator can see at a glance how long it has been since the last tick instead of guessing from the subscription flag.

**Top up to recover**: send lREACT directly to the `DrawReactive` contract address to clear the debt; only a zero debt means real recovery:

```bash
cast call 0x8888888888888888888888888888888888888888 "debt(address)(uint256)" $DRAW_REACTIVE_ADDR --rpc-url $LASNA_RPC_URL  # must be 0
cast balance $DRAW_REACTIVE_ADDR --ether --rpc-url $LASNA_RPC_URL
```

One case at 5/5/5 = 15 minutes (3× the previous 5-minute version) uses about 84 Cron10 ticks ≈ 1.1 lREACT, so `REACTIVE_FUND` of 5–8 lREACT is recommended (**10 lREACT was actually funded in the 2026-12-03 deployment**); the abnormal-case backstop was raised to 30 minutes to match. To just stop the charging, call `emergencyUnsubscribe()` (deployer only, does not depend on a tick); `setPaused(true)` now also **unsubscribes** (paused ticks still cost money — unsubscribing is the only real stop).

**No time counts and no stake is slashed during an outage.** On-chain time keeps moving while the platform is down, but the user did nothing wrong. The first tick after recovery uses `lastTickAt` to measure the outage (a gap above `NORMAL_TICK_GAP=30s` counts as an outage) and emits `onPauseCompensated` to shift the deadlines of running cases forward — **however long the outage lasted is however much time is added back, with no cap**; the only excluded case is an idle gap with no active case and Cron already auto-unsubscribed. Compensation only shifts time, never changes how money is split, and the owner cannot use it to extract funds. If compensation is too late (`LATE_THRESHOLD=60s`), the case goes to a **100% full no-fault refund, no fee, no stake slashing**.

**What if the destination-chain settlement fails?** In the same Lasna tick that sent the callback, the todo was already cleared and Cron unsubscribed; if the Sepolia-side callback fails for lack of gas or a revert, **no money moves and no state changes**. There are now two recovery paths:
- **The note never got sent** → anyone can call `retryCallback(caseId)` to re-send the last callback once. It only re-sends the notification and does not change how money is split; the ledger still re-checks timestamps and deduplicates against repeat settlements. The caller pays Lasna gas plus the contract's lREACT charge.
- **Sepolia is stuck** → the deployer wallet calls `forceSettle(caseId, fault)` to settle directly. `fault=true` performs only a no-fault refund (no fee, no slashing); `fault=false` re-checks timestamps itself and settles under normal rules only if the deadline has genuinely passed. The owner cannot take the money or penalise anyone.

**Forced shutdown backstop**: if a single todo has been watched for over 30 minutes (`MAX_WATCH`) without finishing, it is treated as abnormal (a missed log, a wrong deadline, a failed callback) and a dedicated `onForceVoid` forced-void callback is sent — the ledger immediately issues a 100% no-fault refund with no normal timestamp re-check (that re-check would silently drop it because "the deadline hasn't actually passed", leaving the money stuck forever). The todo list uses swap-and-pop so it genuinely shrinks and per-tick gas does not grow without bound when many cases run at once.

**Amount backstop**: the ledger does not blindly believe "a callback arrived, therefore a timeout happened" — it re-checks the three timestamps; a replayed `onDrawn` counts once; a single settlement is capped at 0.0006 ETH and cumulative settlements at 0.01 ETH, so abnormal states cannot be drained repeatedly.

### Three Guardrails and Test Evidence

All three — "fire only when it should, never do the same thing twice, cap the amounts" — live in the contracts, and `test/Guardrails.t.sol` gives each one cases in **both directions: allowed / should be blocked**:

| Guardrail | Where it is implemented | When blocked | Dedicated tests |
| --- | --- | --- | --- |
| **Fire only when it should** | `DrawReactive.react()` accepts only the system deliverer (`onlySystem`), the subscribed contract address and topic0; `_onFunded()` re-checks tier ≤ 3 and timestamp plausibility; `CaseFunding.onlyLedger` accepts only the designated ledger | Silently dropped (no revert — a revert in Reactive still costs lREACT), or a direct `OnlyLedger` / `NotOwner` revert | `test_G1_*`: 1 allowed, 6 blocked |
| **Never do the same thing twice** | `watchDeadline[caseId] != 0` → `Skipped(dup)`; `onDrawn` returns immediately if already drawn; `funded` / `paid` / `refunded` one-shot switches | No new callback, no duplicate draw, no duplicate settlement (`CaseClosed` / `AlreadyPaid` / `AlreadyRefunded`) | `test_G2_*`: 1 allowed, 5 blocked |
| **Cap the amounts** | `MAX_PAYOUT = 0.0006 ETH` (per settlement), `MAX_TOTAL_SETTLED = 0.01 ETH` (cumulative), `_settleGuard()`; `fund()` blocks over-funding | `PayoutCapExceeded` / `SettlementCapExceeded` / `OverFund` | `test_G3_*`: 1 allowed, 3 blocked |

```bash
forge test --match-contract GuardrailsTest -vv   # 17 dedicated cases
forge test                                      # all 81 cases (including the original 64)
```

The original `test/ConvinceMe.t.sol` also keeps covering these paths (`test_react_onlySystem`, `test_duplicateFundedSkipped`, `test_payout_respectsSingleCap`, `test_totalSettledCap_stopsFurtherSettlement`, and others). This round added **tests and documentation only — no contract code was changed**, so deployed addresses and the on-chain demo are unaffected.

---

## Install / Deploy / Run

Requires Foundry (forge 1.10.0 stable). `lib/` ships with the repo, no extra install needed.

```bash
forge build     # compile
forge test -vv  # full local end-to-end suite (currently 81/81: ConvinceMe.t.sol 64 + Guardrails.t.sol 17)
```

Deployment (five steps, order matters; private keys stay in your local `.env`, never commit them):

```bash
cp .env.example .env      # fill in private keys and RPC URLs
set -a; source .env; set +a    # re-run after every address is filled back in

# 1) Sepolia: crowd-funding + pool
forge script script/Deploy.s.sol:DeployFunding --rpc-url $SEPOLIA_RPC_URL --broadcast
# 2) Lasna: draw + timeout scan (with an lREACT prepayment that pays for every Cron tick)
forge script script/Deploy.s.sol:DeployDraw    --rpc-url $LASNA_RPC_URL   --broadcast
# 3) Sepolia: ledger (the script calls setLedger automatically)
forge script script/Deploy.s.sol:DeployLedger  --rpc-url $SEPOLIA_RPC_URL --broadcast
# 4) Lasna: bind the callback address + subscribe to the three ledger events (ReportSubmitted / Shipped / Received)
forge script script/Deploy.s.sol:SetRecipient  --rpc-url $LASNA_RPC_URL   --broadcast
# 5) Each lab registers and stakes with its own private key (>= 0.003 ETH, effective after 100 blocks)
PRIVATE_KEY=$LAB1_PRIVATE_KEY forge script script/Deploy.s.sol:RegisterLab --rpc-url $SEPOLIA_RPC_URL --broadcast
PRIVATE_KEY=$LAB2_PRIVATE_KEY forge script script/Deploy.s.sol:RegisterLab --rpc-url $SEPOLIA_RPC_URL --broadcast
```

Each step's `console.log` prints an address; fill it back into `.env` as `FUNDING_ADDR` / `DRAW_REACTIVE_ADDR` / `LEDGER_ADDR` and **re-run `set -a; source .env; set +a`** before the next step. The 4 topic0 values printed by step 1 are for verification only — the script uses its built-in defaults and they do not need to be written back.

> ⚠️ New protection: `CaseFunding.setLedger` may now only be called by **the deployer** (so nobody can front-run steps 1 and 3 and bind a fake ledger). Steps 1 and 3 must therefore use **the same private key**, or step 3 reverts.

> ⚠️ **Guarding against stale values (hit on 2026-11-30)**: Foundry reads environment variables in this priority order — **command prefix > terminal shell variable > `.env` file**. If you have ever `source .env` in the terminal, editing the address in the file alone **will not take effect**: the script keeps reading the old shell value. That is exactly how step 4 on 11-27 bound `reportContract` to the old ledger — and that setter can only be called once, with no recovery, so all three contracts had to be redeployed.
> Standard procedure for this version: after each address is written back, **re-run `set -a; source .env; set +a`** so the shell variables update too; `cast call` back after each step to verify; after step 4 confirm both `reportContract()` and `recipient()` equal the new ledger before continuing. If you suspect stale values, `env -u FUNDING_ADDR` before sourcing, or use a command-line prefix to pin the value temporarily.
> In step 5 each lab uses its own key: configure `LAB1_PRIVATE_KEY` / `LAB2_PRIVATE_KEY` in `.env` and swap it with a command prefix, leaving the original `PRIVATE_KEY` untouched. Do **not** use `grep | cut` to extract it — a trailing Chinese comment would be pulled in and cause `vm.envUint: failed parsing $PRIVATE_KEY` (hit during this deployment).

> ⚠️ **Stale broadcast record (hit on 2026-12-03)**: if you see `the previous broadcast ... has unfinished operations`, first use `cast code <address>` to check whether the transaction actually landed on-chain. **If it did, use `--start-fresh` to archive the old record**. Never use `--resume`: it deploys a brand-new Funding contract, leaving the `.env` address out of sync with the already-deployed DrawReactive, and all three contracts must be redeployed.

Demo walkthrough (3-minute video, three-phase state machine; the first two phases are clicked through manually, the third one really plays out a timeout refund) — [watch on YouTube](https://youtu.be/vt_OPFZOHyk); the live app is at [Vercel](https://convince-me-frontend.vercel.app/):

1. Initiator calls `CaseFunding.createCase("Dalian seawater cheack 2", 2)` (full panel 0.0003 ETH; the on-chain subject name is spelled `cheack`, matching its subjectHash) → two accounts `fund` the target (initiator 0.0002 + contributor 0.0001) → Funded
2. Reactive draws automatically, registers the todo as phase ① **and subscribes to Cron** → the ledger records the drawn lab
3. Initiator calls `ledger.markShipped(caseId)` → advances to ② (5 minutes)
4. Drawn lab calls `ledger.confirmReceived(caseId)` → advances to ③ (5 minutes)
5. **Real timeout**: the drawn lab deliberately withholds the report → 5 minutes elapse → Cron tick → `onTimeout` callback → bounty refunded pro rata to contributors + slashed stake split pro rata; todo list empties → **Cron unsubscribed**
6. Front-end setup: three separate browser windows (initiator / lab 1 / lab 2), with the lab that was not drawn only watching; close-ups of the two money flows

> The timeout consequences of the first two phases (awaiting shipment / awaiting receipt) are explained in voice-over — don't actually wait 5 minutes. Only the third phase's 5 minutes are played out for real. The full script is `notes/ConvinceMe-前端界面设计与演示脚本.md` (outside this repo, not synced with this version).
>
> **This round actually produced 3 on-chain cases**: case #1 uses subject `Dalian seawater cheack 1` and demonstrates a phase-③ timeout refund (see column 1 of the three-case hash table in [ONCHAIN.md](ONCHAIN.md)); cases #2 / #3 were each opened against the **same subject** `Dalian seawater cheack 2`, with identical subjectHash, and both full report texts are on-chain. The front end therefore groups them as one subject's history and compares them item by item on the "Report Comparison" page — this is the on-chain proof of "don't believe it? verify it again". Every step's hash for all three cases is in [ONCHAIN.md](ONCHAIN.md).

---

## How to Verify

1. **Local logic**: `forge test -vv`, **81 tests green** (`ConvinceMe.t.sol` 64 + `Guardrails.t.sol` 17 guardrail cases), covering: tier amounts, pro-rata contributor ledger, `creator` permissions, no clock at the draw, three-phase progression, assumed receipt, **phase ① refund minus 1% fee, no penalty / phase ③ refund minus 1% fee + stake slashing**, callback authentication, list snapshots / delayed effect / declared-tier filtering, report submission and payout, duplicate-submission blocking, **Cron: not subscribed at deployment / subscribed on Funded / unsubscribed when the case ends (including six-parameter consistency)**, pause switch, re-test history; plus three guardrail tests: `setLedger` deployer-only, early callback rejected, replayed draw callback counted once, over-funding blocked, per-settlement and cumulative caps, **correct decoding of the two-value `Funded` event data**, the 30-minute hard-cap stop-loss, owner one-click unsubscribe, self-healing on an empty watch list. This version added 8 more: 5/5/5 windows and the 30-minute hard-cap constants, decoupling the 0.003 registration floor / 0.0003 eligibility line / 0.0003 penalty, rejecting below-minimum registration and accepting overpayment, anyone topping up a stake without re-registering, rejecting zero-amount and unknown-address top-ups, the three withdrawal blockers plus the success path, one penalty after a top-up keeping eligibility, and a lab that paid only the floor keeping eligibility after one timeout. Then the 17 `Guardrails.t.sol` cases in both directions — allowed / should be blocked — for the three guardrails (see "Three Guardrails and Test Evidence" above). Real Cron billing cannot be reproduced locally.
2. **Every step verifiable on-chain**: for the three on-chain demos of 2026-12-03 (1 timeout refund + 2 on-time report payouts), the creation / funding / Reactive `react()` / draw (`onDrawn` callback writes into the ledger) / shipment / receipt / timeout settlement or report + payout hashes are all in [ONCHAIN.md](ONCHAIN.md), ready to click through in the relevant explorer.
3. **Callback authenticity**: calling `CaseLedger.onDrawn` / `onTimeout` directly is rejected by the auth modifier, proving records can only be written by Reactive through the Callback Proxy.
4. **Anti-manipulation**: `test_labRegisteredAfterCaseStart_notInSnapshot` (a lab registered later cannot enter an already-open case), `test_removedLabStillInExistingCaseSnapshot` (removal takes effect late; existing cases are unaffected), `test_labDeclaringOnlySingle_neverDrawnForFull` (a lab declaring only the single-item tier is never drawn for the full-panel tier).
