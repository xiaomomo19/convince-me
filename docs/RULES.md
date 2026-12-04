# Rules and Pricing

> **English** · [中文](RULES.zh.md)

> Deep-dive appendix to the [README](../README.md): the full rule set, anti-manipulation design, where the amounts come from, and the limitations stated up front. Judges only need the main README; come back here for Q&A or reproduction.

---

## Full Rule Set (Including Anti-Manipulation Design)

| # | Rule | Why |
|---|---|---|
| 1 | **Tier menu**: single item 0.0001 / standard 0.0002 / full panel 0.0003 ETH, picked at creation with the amount filled in automatically | The initiator should not type an arbitrary amount, or "why this number?" has no answer. Tiers are **small testnet demo values**; a real project would configure them from published testing prices (see "Tier Pricing Rationale" below) |
| 2 | **Labs self-register with a minimum 0.003 ETH stake (can pay more, can top up any time) and declare which tiers they can handle** | The stake is paid on entry, not after being drawn; a drawn lab cannot refuse (refusal = breach = slashing); declaring a range lets it decline tiers it cannot do, but within the declared range the draw stays random. The 0.003 registration floor decides the first payment; the eligibility threshold `stakeAmount()` = 0.0003 ETH (exactly one penalty) is separate, so one penalty does not cost eligibility |
| 3 | **List changes take effect after a 100-block delay + every case freezes the lab-list snapshot at creation** | The list is the control point: if it can be changed at the last moment, the randomness is fake. The delay blocks "slot in your own people"; the snapshot blocks "rewrite the list afterwards". The team can add/remove labs (to eject bad actors) but cannot touch a specific draw |
| 4 | **The draw is random only within the snapshot and among labs that declared that tier; no clock starts at the draw** | Same as above: the pool is locked the moment the case is created; timing only begins when the initiator clicks "Shipped" |
| 5 | **Three-phase state machine, each phase with its own countdown** (demo fixed at 5 / 5 / 5 minutes) | Starting the clock when the money is pooled would be unfair — the sample has not even arrived, yet the lab would be penalised. Advancing phase by phase keeps responsibility tied to the phase |
| 6 | **① Awaiting shipment timeout → bounty refunded minus the 1% fee, nobody penalised** | The lab has not started work; penalising it makes no sense |
| 7 | **② Awaiting receipt timeout → receipt is assumed, advance to phase ③** | A lab might "not click Received" to dodge the clock; assumed receipt closes that loophole and the initiator's sample is not wasted |
| 8 | **③ Awaiting report timeout → bounty refunded minus the 1% fee, pro rata to contributors + exactly one `SLASH_AMOUNT` of stake slashed and split pro rata** | Contributors get back in proportion to what they put in (not an even split); slashed stake carries no platform fee, it is a penalty paid entirely to contributors. Each timeout always slashes a fixed 0.0003 ETH, and any extra stake stays on the books for future work |
| 9 | **No lab declares that tier → automatic refund (minus the 1% fee), nobody penalised** | If nobody can be drawn, the money must not be locked forever |
| 9a | **Platform outage / late settlement / abnormal case past 30 minutes → 100% full refund, no fee, no stake slashing** | Neither contributors nor labs are at fault; the platform is. The chain cannot tell "was there an outage", but it can tell "was the settlement late", and triggers a no-fault refund on that basis |
| 9b | **The 1% fee is charged only on successful settlement and normal timeout refunds, never in fault scenarios** | The fee pays for a service the platform provided; a fault is the platform's own problem, so it cannot charge users again. The recipient is the deployer wallet, hard-coded into the contract and immutable |
| 10 | **Cron subscribed on demand: not at deployment, on `Funded`, unsubscribed when the case ends** | Zero cost when idle; prevents burning lREACT on an empty subscription right after deployment (a pitfall in the earlier version). The chain does not execute timeout refunds by itself, so Cron scanning is still needed. **Each case also has a 30-minute hard cap** (it must exceed the 15-minute normal 3-phase flow, or a healthy case would be misjudged as abnormal); on abnormality it force-settles and unsubscribes instead of burning money indefinitely |
| 11 | **Disagree? Open another case; the whole history for the subject stays** | The core idea: trust accumulates through repeated re-tests, not through any single conclusion |
| 12 | **Three guardrails: only the right callbacks / each event processed once / capped amounts** | The ledger re-checks timeouts against its own timestamps and replayed callbacks do not double-count; over-funding is blocked, with ≤ 0.0006 ETH per settlement and ≤ 0.01 ETH cumulative (see [RUNBOOK.md](RUNBOOK.md#three-guardrails-and-test-evidence)) |

Why the stake has to be a real deterrent: the higher the bounty, the cheaper it becomes to bribe a lab when the stake is small — someone pays privately for a fake report, and if a breach costs only a tiny stake, cheating pays. A real project should set the stake ≥ the highest-tier bounty so a breach is a net loss. The stake is a refundable deposit; honest behaviour costs nothing. `MIN_STAKE = 0.003 ETH` in the current contract is a **small testnet value** that only demonstrates the eligibility threshold, not real deterrent strength.

**The registration floor, the penalty and the eligibility line are three separate constants**: `MIN_STAKE` (0.003 ETH) is the minimum first payment, `SLASH_AMOUNT` (0.0003 ETH) is the fixed amount deducted on each timeout (split pro rata among contributors), and `stakeAmount()` returns the **eligibility line = 0.0003 ETH** (exactly one penalty). Splitting them matters for two reasons: raising the registration amount does not push a single settlement past the `MAX_PAYOUT = 0.0006 ETH` cap; and if the eligibility line were also 0.003, one penalty would leave 0.0027 and the lab would immediately lose eligibility — wasting the change. At 0.003 the stake survives 10 timeouts and only hits zero on the tenth.

**Top-up / withdrawal (added in this version)**:
- `CaseLedger.addStake(address lab)` accepts any ETH amount; anyone can top up the stake of a registered, non-removed lab **without `removeLab()` + `registerLab()`**, and without waiting 100 blocks again. Only registered labs are accepted, so money cannot be sent to an unknown address and locked.
- `CaseLedger.withdrawStake()` is called by the lab itself and returns its entire remaining stake. It must first `removeLab()` and wait until `removedBlock + LISTING_DELAY` (about 200 blocks / 40 minutes in total) — longer than the 15-minute normal flow and the 30-minute forced-void cap, to ensure no case is still in flight and the lab cannot pull its stake to escape a penalty. After withdrawal the stake is zero and re-registration is required to take work again.

---

## What a Lab Gets Out of It (The DeSci Bounty Model, With Precedent)

1. **Money**: crowd-funded funds go into the bounty pool; whoever is drawn and submits the report gets paid automatically
2. **Reputation**: a public record saying "I ran an impartial test" becomes a credential
3. **Cover**: a random draw lets the lab say "I didn't pick a side, the system picked me" — safer than volunteering

---

## Tier Pricing Rationale

**The current contract uses small testnet demo values** (single item 0.0001 / standard 0.0002 / full panel and demo tier 0.0003 ETH): test tokens are hard to get, so demo cost should stay low; here the amounts are just numbers driving the mechanism. They are a **snapshot written into the contract at deployment** (`_tierTargets` and `MIN_STAKE` / `SLASH_AMOUNT` in `src/CaseFunding.sol`), not a live price pulled from the internet at runtime — see "Price Mechanism: What Can Be Automated and What Cannot" at the end of this section. A real project should reset the amounts to the real tiers below.

Real-tier basis: published price lists from third-party testing agencies, converted at the 2026-11-25 rate (1 ETH ≈ 11,100 CNY) and rounded:

| Tier | Suggested real amount | Current demo amount | Test covered | Source of public quote |
|---|---|---|---|---|
| Single-item quick test | 0.05 ETH (≈ 550 CNY) | 0.0001 ETH | One indicator (COD / ammonia nitrogen, etc.) | Ju Jiantong single item 400–1000 CNY; Shaoguan testing 50–180 CNY/sample |
| Standard multi-item | 0.1 ETH (≈ 1,100 CNY) | 0.0002 ETH | Surface water standard 10 items + CMA | Kejian Testing 500–800 CNY; Jiujiang government tender 25 items at 2,150 CNY/report |
| Full panel | 0.3 ETH (≈ 3,300 CNY) | 0.0003 ETH | Full panel + CMA report | Kejian Testing full indicators 2,000–4,000 CNY; Ju Jiantong seawater full set ≈ 3,800 CNY/group; CMA report adds 20–40% |
| Lab stake | ≥ 0.3 ETH (1:1) | 0.003 ETH registration floor | Covers the highest-tier bounty as a deterrent; eligibility line 0.0003, each breach slashes only 0.0003 ETH | — |

Honest caveat: these are agencies' public quote pages, not official prices, and they vary widely by city. The demo deliberately uses scaled-down values for easy reproduction and does not present them as real costs. A real project should have testing professionals set the menu.

### Price Mechanism: Why the Demo Uses Fixed Values, and How a Real Project Would Add a Feed

**First separate the two layers of "price" — they change at completely different rates:**

| Layer | Who sets it | How often it changes | Can it be automated? |
|---|---|---|---|
| Testing quote (CNY) | Testing agencies' price lists | Once every few months | No public data source; a human sets it and occasionally updates it |
| ETH exchange rate | The market | Daily | Chainlink price feeds already exist and nodes update them automatically |

The table above uses the 2026-11-25 rate, a **snapshot of that moment**. ETH moves daily, so 0.05 ETH today is not 550 CNY next week. That is why the numbers are "a snapshot set at deployment from published quotes", not a live refresh at runtime.

**Why the contract cannot just "pull a price from the internet":**

1. On-chain contracts have no network access; they cannot fetch a web page themselves.
2. Having the front end fetch it and write it on-chain does not help — the chain cannot verify a front-end-supplied number, and anyone can bypass the front end and submit a fake one. For the number to be trustworthy, oracle nodes must sign it and write it on-chain; the contract merely reads it.
3. That would also need an "administrator" updating it manually every day — nobody has an incentive to do that forever, and it contradicts Track 2's "set it up and leave it alone". Oracle nodes, by contrast, earn LINK for feeding prices and get punished for misbehaviour: it is a business, not a favour, so you don't have to hire anyone.

**The right mental model for a Chainlink price feed:** nodes (off-chain, economically incentivised) fetch exchange data, aggregate multiple sources and sign it → write it into an on-chain aggregator → your contract calls `latestRoundData()` to **read the latest price for free**. That is a `view` call: **no LINK, no subscription, no approval needed**. The Sepolia ETH/USD feed is at `0x694AA1769357215DE4FAC081bf1f309aDC325306`.

**Critical clarification: test tokens have no real price.** The Sepolia feed reports the price of **real ETH** (nodes pull it from real exchanges), while the crowd-funding uses **test ETH** from a faucet, worth 0 and with no market at all. So "1 ETH ≈ 3,000 USD" has no computational relationship to the bounty — pricing test tokens with real-ETH market data breaks the equation. That is the fundamental reason the demo **does not wire a feed into amount calculations**.

**What this demo does:** tier amounts are fixed snapshot demo values, no feed. If you want to show market data in the front end, display a read-only "Chainlink live ETH/USD ≈ $xxxx" as decoration, but **state clearly that it does not participate in amount calculation** — do not present it as "we price automatically", or one question from a judge exposes it.

**A production version would add the feed:** anchor tiers to fiat amounts (testing quotes, human-set, occasionally revised), have the contract read the ETH/USD feed to convert fiat into the ETH target; lock the conversion at case creation (same pattern as the lab-list snapshot) so the amount does not drift during crowd-funding; convert the stake from the highest-tier fiat amount. ETH volatility is then handled automatically with no human maintenance, and every amount stays verifiable.

> One more terminology trap: **LINK is Chainlink's token** (used to pay for services such as VRF randomness and Functions) and has nothing to do with Reactive Network's **chain 1597** — the two are only easy to confuse in Chinese documentation. **Testnet LINK** is a free practice token from a faucet, worth nothing. This project uses no VRF, no Functions, and reading a feed is free — so **LINK is never needed at all**.

---

## Limitations (Stated Up Front)

- A mechanism prototype; it does not change the legal force of official conclusions and is not a substitute for regulation
- **Testnet prototype: no defence against zero-value or malicious funders.** `fund()` accepts a 0-value contribution, so the same address can be pushed into the funder list repeatedly; refunds are sent to each funder in a loop, and a single rejecting contract reverts the entire refund. Ordinary wallet funding and the three on-chain demo cases are unaffected. Fixing it means changing `CaseFunding` and redeploying all three contracts (invalidating the addresses, 32 transaction hashes and the demo video), so it is deferred to a post-hackathon version
- **Testnet prototype: four known gaps in timing and settlement.** `onPauseCompensated` has no replay guard, so reporting the same outage twice adds the compensation twice; the `forceSettle(id, true)` fault-refund branch does not re-check whether the deadline passed (the owner can only trigger a no-fault refund and cannot take funds or penalise anyone); deadlines are computed from the source-chain Sepolia event timestamp while whether it is due is judged by Lasna block time, so clock skew between the two chains shifts the outcome; `LATE_THRESHOLD=60s` is tight for Cron10 jitter, so a slow tick can turn a normal timeout into a 100% no-fault refund. All four require contract changes and a redeploy, so they are deferred to a post-hackathon version
- **Sampling, shipping and submission are off-chain**: physical chain-of-custody (seals / GPS / handover signatures) is not tracked, and the submitted sample cannot be guaranteed to match the site. Trust comes not from any single test but from "anyone can open another case, and history cannot be deleted"
- Lab qualifications rely on third-party accreditation; this system provides the mechanism, not certification (a shell company could also stake and register)
- On-chain records are evidentiary leads; whether a court admits them is a separate question
- Pseudo-random (event txHash + block number + caseId mixed): publicly auditable but not cryptographically secure, and a verifier can slightly influence it; a real deployment needs an external VRF
- The initiator picks the tier and the system executes it; the system is not responsible for "picking the wrong tier" (the report states the tier)
- Tier amounts are a **snapshot** set at deployment from published quotes and do not track ETH price; demo test tokens have no real price, so no price feed is wired into amount calculations (see "Tier Pricing Rationale / Price Mechanism")
- "Shipped" is the initiator's **unilateral declaration**; the chain does not verify sample authenticity. Assumed receipt is like a parcel's "implied signed-for": it records "both parties declared the handover complete", not that the parcel wasn't swapped. There is deliberately no "I never received it" dispute button — the chain cannot adjudicate that
- **Full report text is permanently public and cannot be deleted**: once on-chain, anyone can read it forever (20,000-byte limit per report). Fine for demo text; a real project must redact before submission
- **Fault detection depends on outage facts supplied by the deployer**: the chain cannot read Lasna's subscription/debt state, so the compensation window is inferred by the contract from tick intervals; in theory it could be 0 (the owner cannot use compensation to take money or penalise anyone, only to shift time)
- Timeout refunds rely on Cron scanning every tick, **not second-precision**: they are processed on the first tick after the deadline (Cron10 ≈ 10-second tolerance)
- Real Cron billing / unsubscription **cannot be reproduced with local mocks**; only post-deployment Reactscan checks can confirm the subscription was active and was cancelled when the case ended. `forge test` only verifies the subscribed/unsubscribed flags
