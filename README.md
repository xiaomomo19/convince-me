# Convince Me

> **English** · [中文](README.zh.md)

> **Don't believe it? Then verify it again.**

*They say it's safe. Convince me.*

| What you want | Where to go |
|---|---|
| **Try it / watch it** | [Live App](https://convince-me-frontend.vercel.app/) · [Demo Video](https://youtu.be/vt_OPFZOHyk) |
| **No wallet needed** | [Interactive demo](https://convince-me-frontend.vercel.app/?demo=mock&view=activities&speed=10) — local state machine, same rules, 10× faster, no MetaMask |
| Understand it in 30 seconds | [In One Sentence](#in-one-sentence) · [Flow](#flow) |
| See why it can be trusted | [Why You Can Trust It](#why-you-can-trust-it) · [Architecture](#architecture) |
| **Is it actually running?** | [Live On-Chain Verification](#live-on-chain-verification) (contract addresses + 3 real cases) |
| Run it myself | [Quick Start](#quick-start) |
| Q&A / deep dive | [Rules & Boundaries](docs/RULES.md) · [Failures & Operations](docs/RUNBOOK.md) · [All Transaction Hashes](docs/ONCHAIN.md) |

---

## In One Sentence

Anyone can crowd-fund an independent test. If you don't believe the result, fund another one. Every result is permanently recorded.

## Where It Started

"I'll take responsibility if anything goes wrong."

That line was said on camera after the 2010 Dalian oil spill. It did not make anyone feel safe about eating seafood.

Someone caught a fish outside the pollution zone named in the official bulletin. Once cooked, it smelled of diesel.

**The report said the water met the standard. The pot smelled of diesel.**

What was missing was never data. It was *a reason to believe it*.

This project is not another bulletin. It is **the right to verify again** — pool money, randomly draw an unrelated laboratory, take a fresh sample, run the test again, and leave the result on-chain where nobody can delete it. Still not convinced? Draw another lab and do it once more.

In the end, trust is not something anyone declares. It is whatever the accumulated results on the table say.

> Factual basis: the 2010-07-16 Dalian oil spill. The official bulletin reported seawater meeting China's Class II standard and seafood safe to eat; around the same time, press interviews found residents who still would not eat seafood, and one person caught a diesel-tainted fish outside the officially announced pollution zone. Based on public reporting, not fiction.

## What It Solves

Faced with "the institution says it's safe", ordinary people get exactly two options: believe it, or don't. This project adds a third: **start your own re-test, and express distrust as many times as you like** — every re-test is publicly recorded and the results sit side by side. Trust is not announced; it accumulates one re-test at a time.

## What People Do, What the Chain Does

**In plain words**: someone puts up a bounty for a re-test → the system randomly picks a lab → the sample is shipped → the lab writes the report → the money is paid automatically and the report stays public forever. Anyone who wants to dispute it puts up another bounty, draws another lab, and lays the two reports side by side.

People make only a few decisions: **whether to open a case, which tier to pick, whether to contribute, and whether a lab registers to take work**. Once the money is in, everything else is automatic — the draw, deadline reminders, timeout refunds, bounty payment, and the on-chain record. That is the core of Track 2: "set it up once, then leave it alone".

The automation is handled by the Reactive Network: think of it as **a timer with no button to press, plus a cross-chain messenger** — it watches events on one chain and, when the time comes, delivers a message to another chain to trigger a draw or a timeout settlement. No server, no background script, no administrator watching a dashboard.

A few terms, explained once:

| Term | Plain English |
|---|---|
| Sepolia / Lasna | Two testnets. Money and reports live on Sepolia; the automation "timer" lives on Lasna. All free test tokens, no real money involved |
| Callback | A message Lasna sends back to Sepolia, e.g. "this case timed out, refund it" |
| Cron | A timer that scans the to-do list every 10 seconds to see who has timed out |
| lREACT | The test token on Lasna that pays for automated execution. Run out and the system stops; top up and it resumes |
| Fingerprint | A checksum computed from the full report text. Change one character and the checksum changes |

## Flow

1. Someone opens a re-check (names the subject) and **picks a tier** (single item 0.0001 / standard 0.0002 / full panel 0.0003 ETH, test tokens). The amount comes from the tier and cannot be typed in freely
2. Contributions reach the target → automatic draw: one lab is picked at random from **the lab-list snapshot frozen at the moment the case was opened**. **The draw only selects the lab; the clock does not start here**
3. A three-phase state machine, **each phase with its own 5-minute countdown** (demo value); responsibility follows the phase:

| Phase | Who must do what | What happens if they don't |
|---|---|---|
| ① Awaiting shipment | Initiator clicks "Shipped" | Bounty refunded **minus a 1% fee**, nobody penalised (the lab hasn't started work) |
| ② Awaiting receipt | Drawn lab clicks "Received" | **Receipt is assumed** — like a parcel's implied signed-for status, so responsibility cannot be dodged; auto-advances to phase ③ |
| ③ Awaiting report | Lab submits the full report text | Bounty refunded **minus a 1% fee**, pro rata to contributors, plus one 0.0003 ETH stake slashed and split pro rata among contributors |

4. The lab submits the report: **the full text is written into the contract**, and the contract computes the fingerprint from that text itself. Anyone can read the full text on a block explorer and verify the fingerprint — no dependence on anyone's browser or local storage
5. Report on time → **99% of the bounty goes to the lab automatically, 1% to the deployer**; the stake stays locked so the lab keeps its eligibility
6. Platform outage / late settlement / abnormal case past 30 minutes → **100% full refund, no fee, no stake slashing** (the user did nothing wrong, so the platform does not pass its own failure on)
7. Someone else doesn't buy it → opens another case → another lab is drawn → the whole history for that subject remains, and multiple reports can be compared side by side

> All 12 rules, why the stake is set this way, and where the amounts come from: [docs/RULES.md](docs/RULES.md).

## Why You Can Trust It

| Question | How the mechanism answers it |
|---|---|
| Can the draw be rigged? | List changes **take effect after a 100-block delay**, and every case freezes the list snapshot at creation. The draw is random within that snapshot, restricted to labs that declared they can handle that tier. The team can remove bad actors but cannot influence any specific draw |
| Can a report be altered? | Full text is on-chain and the contract computes its fingerprint; one changed character breaks the fingerprint, and history cannot be deleted |
| Can the automation go rogue? | Only approved addresses and events are accepted, an event is processed once, and there are two caps — ≤ 0.0006 ETH per settlement / ≤ 0.01 ETH cumulative. The ledger also re-checks timeouts against its own timestamps |
| If the platform itself fails, does the user lose out? | No: no time counts and no stake is slashed during an outage; if it cannot be made up, a 100% no-fault refund is issued |

## Architecture

Three legs with separate jobs. Both source and destination chains are Sepolia (same chain, different contracts); Reactive runs on Lasna:

| Leg | Contract | Chain | Job |
|---|---|---|---|
| Crowd-funding + pool | `CaseFunding.sol` | Sepolia | Tier menu, case creation, contributions, contributor ledger, escrow for bounty and stakes, payouts / pro-rata refunds |
| Draw + 3-phase timeout scan | `DrawReactive.sol` | Lasna | Subscribes to `Funded`, draws and registers a todo, subscribes to Cron at that moment; watches shipment / receipt / report events to advance or clear todos; checks timeouts every tick; unsubscribes from Cron when the todo list empties; outage time compensation; 30-minute forced void |
| Ledger | `CaseLedger.sol` | Sepolia | Lab registration / stakes / list snapshots, the three timestamps, stores full report text + self-computed fingerprint, triggers payout / refund, no-fault fault refunds, keeps all history |

```
open a case (pick tier) + target reached ──Funded──> Reactive (1) seed callback to draw, (2) register todo phase 1 (5 min), (3) subscribe to Cron now
                                        │  (the draw only picks a lab; the clock does not start here)
       initiator clicks "Shipped" ──Shipped──> Reactive advances todo to phase 2 (5 min)
                                        │
       lab clicks "Received" ──Received──> Reactive advances todo to phase 3 (5 min)
                                        │
lab submits full report ──> ledger stores text + self-computed hash ──> pay 99% to lab, 1% to deployer ──┐
        └─ReportSubmitted──> Reactive clears todo; when empty → unsubscribe Cron                        │
                                                              │
Cron tick ──> Reactive checks each phase for a timeout:                                                │
   1 not shipped → onTimeout → refund bounty minus 1% fee, no penalty                                   │
   2 not received → onDefaultReceived → assume received, advance to phase 3                             │
   3 no report → onTimeout → refund minus 1% pro rata + slash one stake, split pro rata ──────────────┤
   late / abnormal / platform fault → onForceVoid or late check → 100% full refund, no fee/penalty ──┤
                                                              │
anyone unconvinced ─> open another case ─> another record under the same subject, history side by side ┘
```

**What the chain is actually for**: not a notebook. It makes the right to "verify again" impossible to take away, and it makes money handling (bounty payout, timeout refund, stake slashing) run automatically with no referee. A single report may still be wrong, but anyone can open another case, history cannot be deleted, and the cost of faking results grows with every round.

## Live On-Chain Verification

**Three contracts (deployed 2026-12-03, currently active)**

| Chain | Contract | Address |
|---|---|---|
| Sepolia | `CaseFunding` | [`0x3bD4ed5c0dd2F6903902da2Fe172d29ed5368222`](https://sepolia.etherscan.io/address/0x3bD4ed5c0dd2F6903902da2Fe172d29ed5368222) |
| Lasna | `DrawReactive` | [`0xD5f4d914E1406449B95de981e5a810F4A11A3996`](https://lasna.reactscan.net/address/0xD5f4d914E1406449B95de981e5a810F4A11A3996) |
| Sepolia | `CaseLedger` | [`0x51f305a59e03C10D6a7b282FfF256f96714074E0`](https://sepolia.etherscan.io/address/0x51f305a59e03C10D6a7b282FfF256f96714074E0) |

Read back on-chain: `Funding.ledger()` = `Draw.recipient()` = `Draw.reportContract()` = the new ledger; both labs staked 0.003 ETH each, list effective after a 100-block delay; `REACTIVE_FUND` actually funded with 10 lREACT.

**Three real cases (all on this same contract version)**

- **case #1**: after all three phases the lab deliberately withheld the report → a real phase-③ timeout; bounty refunded pro rata minus the 1% fee, plus one stake slashed
- **case #2 / #3**: **two independent re-checks of the same subject `Dalian seawater cheack 2`**, reports submitted on time, full text on-chain, bounty paid to the labs. Two English "Seawater Analysis Report" files measured petroleum oils at **0.37 / 0.42 mg/L**; the front-end "Report Comparison" page puts them side by side item by item — this is the on-chain proof of "don't believe it? verify it again"
- One `PauseCompensated` event appeared after the draw in each of cases #2 / #3, showing the outage-compensation mechanism really fired on-chain, without changing how funds were split

**8 deployment transactions + every step of the 3 cases** (creation / funding / `react()` / draw / shipment / receipt / settlement, 24 transactions) are in [docs/ONCHAIN.md](docs/ONCHAIN.md), ready to click through and verify.

**Local tests**: `forge test` → **81 / 81 passing** (`test/ConvinceMe.t.sol` 64 + `test/Guardrails.t.sol` 17). Real Cron billing cannot be reproduced locally; check Reactscan to confirm the subscription was active and was cancelled when the case ended.

## Quick Start

Requires Foundry (forge 1.10.0 stable); `lib/` ships with the repo, no extra install needed.

```bash
forge build
forge test -vv     # 81/81
```

Five deployment steps (order matters; private keys stay in your local `.env`):

```bash
cp .env.example .env
set -a; source .env; set +a    # re-run after every address is filled back in

forge script script/Deploy.s.sol:DeployFunding --rpc-url $SEPOLIA_RPC_URL --broadcast
forge script script/Deploy.s.sol:DeployDraw    --rpc-url $LASNA_RPC_URL   --broadcast
forge script script/Deploy.s.sol:DeployLedger  --rpc-url $SEPOLIA_RPC_URL --broadcast
forge script script/Deploy.s.sol:SetRecipient  --rpc-url $LASNA_RPC_URL   --broadcast
PRIVATE_KEY=$LAB1_PRIVATE_KEY forge script script/Deploy.s.sol:RegisterLab --rpc-url $SEPOLIA_RPC_URL --broadcast
PRIVATE_KEY=$LAB2_PRIVATE_KEY forge script script/Deploy.s.sol:RegisterLab --rpc-url $SEPOLIA_RPC_URL --broadcast
```

The address printed at each step goes back into `.env` as `FUNDING_ADDR` / `DRAW_REACTIVE_ADDR` / `LEDGER_ADDR`; **re-run `set -a; source .env; set +a`** before the next step. Each lab needs a ≥ 0.003 ETH stake and the list becomes effective after 100 blocks. For the front end, sync the three `VITE_*` addresses in `frontend/.env`, then:

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173/
```

No setup at all? Use the [live app](https://convince-me-frontend.vercel.app/) or the [no-wallet simulator](https://convince-me-frontend.vercel.app/?demo=mock&view=activities&speed=10) in the table above.

> ⚠️ Deployment pitfalls (environment-variable precedence, stale broadcast records needing `--start-fresh`, trailing comments on private-key lines) and the full demo walkthrough: [docs/RUNBOOK.md](docs/RUNBOOK.md).

## When Things Go Wrong

**Running out of balance stops the system, but it does not recover by itself.** Every Cron tick costs lREACT; once in debt the network silently stops delivering — and stops charging — while `cronSubscribed` still reads `true`. Only `lastTickAt` tells you how long it has been down. **To recover**: send lREACT directly to the `DrawReactive` address to clear the debt, then use `cast call 0x8888…8888 "debt(address)(uint256)" $DRAW_REACTIVE_ADDR --rpc-url $LASNA_RPC_URL` — only a result of 0 means real recovery. To just stop the bleeding, call `emergencyUnsubscribe()` (deployer only).

**What if the destination-chain transaction fails?** The Lasna tick that sent the callback has already cleared the todo and unsubscribed from Cron; if the Sepolia-side callback fails, **no money moves and no state changes**. Two recovery paths: anyone can call `retryCallback(caseId)` to re-send the last callback (it only re-sends the notification; the ledger still re-checks timestamps and deduplicates); the deployer wallet can call `forceSettle(caseId, fault)` as a manual fallback, where `fault=true` triggers a 100% no-fault refund with no fee and no slashing. A 30-minute `MAX_WATCH` forced void is the last backstop.

**No time counts and no stake is slashed during an outage.** The first tick after recovery measures the outage and shifts the deadlines of running cases forward; if that is no longer possible, a 100% no-fault refund is issued. The owner cannot extract money or penalise anyone through time compensation.

> Full failure modes, top-up commands, the demo script and the list of 81 test cases: [docs/RUNBOOK.md](docs/RUNBOOK.md).

### Three Guardrails and Test Evidence

| Guardrail | When blocked | Dedicated tests |
| --- | --- | --- |
| **Fire only when it should**: only the system deliverer, a specified contract address and event topic0, and only the designated ledger may move money | Silently dropped, or `OnlyLedger` revert | `test_G1_*`: 1 allowed + 6 blocked |
| **Never do the same thing twice**: todos deduplicated by caseId, replayed draw callbacks return immediately, `funded/paid/refunded` one-shot switches | No duplicate draw, no duplicate settlement | `test_G2_*`: 1 allowed + 5 blocked |
| **Cap the amounts**: ≤ 0.0006 ETH per settlement, ≤ 0.01 ETH cumulative, and no over-funding | `PayoutCapExceeded` / `SettlementCapExceeded` / `OverFund` | `test_G3_*`: 1 allowed + 3 blocked |

```bash
forge test --match-contract GuardrailsTest -vv   # 17 dedicated cases
```

Code lives in `src/DrawReactive.sol` / `src/CaseLedger.sol` / `src/CaseFunding.sol`; the three guardrails and their test evidence are in [docs/RUNBOOK.md](docs/RUNBOOK.md#three-guardrails-and-test-evidence).

## Limitations (Stated Up Front)

- A mechanism prototype. It does not change the legal force of official conclusions and is not a substitute for regulation; on-chain records are evidentiary leads, and whether a court admits them is a separate question
- **Sampling, shipping and submission are off-chain.** Physical chain-of-custody is not tracked and the submitted sample cannot be guaranteed to match the site; "Shipped" is the initiator's unilateral declaration, and the chain does not verify sample authenticity
- Lab qualifications rely on third-party accreditation; this system provides the mechanism, not certification
- The draw is pseudo-random (txHash + block number + caseId): publicly auditable but not cryptographically secure. A production system needs an external VRF
- **Full report text is permanently public and cannot be deleted** (20,000-byte limit per report); a real deployment must redact it before submission
- All amounts and windows are small testnet demo values; tiers are a snapshot set at deployment from public price lists and do not track live markets

> All 11 limitations, tier pricing rationale and the Chainlink price-feed discussion: [docs/RULES.md](docs/RULES.md).

## Demo Video

- **Demo video** — [Watch on YouTube](https://youtu.be/vt_OPFZOHyk)
- **Live app** — [Open on Vercel](https://convince-me-frontend.vercel.app/) (connects to the Sepolia / Lasna testnets; no install needed)

> On-chain cases available for verification: case #1's full timeout-refund flow, and case #2 / #3's two English reports compared item by item on the comparison page (hashes in [docs/ONCHAIN.md](docs/ONCHAIN.md)).

## AI Usage

This project was built with an AI coding assistant (WorkBuddy), documented here for reproducibility and review:

- **AI-generated**: the core logic of all three contracts, Foundry configuration, deployment scripts, all local tests, and the README structure and copy editing
- **Human-owned / reviewed**: project direction and concept (the "verify again" core, the Dalian case, track selection), the rule set line by line, architecture decisions, actually executing every command, private keys and deployment, and the submission
- **How to verify**: `forge build` passes + `forge test` 81 tests green; each assertion maps to one business rule; contracts follow Reactive's official `AbstractReactive` / `AbstractCallback` and its official Cron callback pattern; deployment and on-chain operations were executed by a human after checking the hashes
