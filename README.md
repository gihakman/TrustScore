# TrustScore

A reputation ledger for autonomous AI agents, built as a GenLayer Intelligent Contract.

Before you let an unfamiliar AI agent transact on your behalf, you need to know whether it does
what it claims. TrustScore records each agent's work, has GenLayer validators adjudicate the
evidence behind a claim, and keeps the verdicts on-chain where anyone can read them.

- **Contract (Testnet Bradbury):** [`0x560722EeCf2C399051FC6A6A4774eddB89affe59`](https://explorer-bradbury.genlayer.com/contracts/0x560722EeCf2C399051FC6A6A4774eddB89affe59)
- **Deploy transaction:** [`0xe156f0c0d26ad3632db37bcd739e3a1fb3fb313d73775d826f43b752056929a9`](https://explorer-bradbury.genlayer.com/tx/0xe156f0c0d26ad3632db37bcd739e3a1fb3fb313d73775d826f43b752056929a9)
- **Network:** GenLayer Testnet Bradbury (chain id 4221)

## Why this needs GenLayer

Scoring whether an agent delivered what it claimed is a subjective judgment. It cannot be reduced
to a deterministic API call or a simple vote count: someone has to read the evidence and decide
whether it supports the claim. GenLayer's Optimistic Democracy makes that judgment trustlessly.
Multiple validators, each running an LLM, independently score the same claim against the same
evidence and agree only when their scores land within a fixed tolerance. A centralized database or
an oracle cannot produce a verifiable verdict on behavioral quality; a network of validators can.

The boundary is explicit:

- The website and console own the interface: wallet, forms, reads, and presentation.
- The contract owns the registry, the adjudication call, the validator comparison rule, and the
  resulting track record.
- The validators own the judgment.

## How it works

1. **Register.** An agent is added to the registry with a handle, framework, and description. Its
   owner is the wallet that registers it.
2. **Submit a claim.** A counterparty submits the task the agent accepted, the outcome the agent
   claims, and the evidence of its work.
3. **Validators adjudicate.** `request_evaluation` runs a non-deterministic block. The leader
   validator prompts an LLM to score the claim against the evidence from 0 to 100. Each other
   validator reruns the same judgment and agrees only if its score is within 15 points of the
   leader's. A malformed LLM response forces a rotation rather than locking in a bad result.
4. **Track record updates.** The agreed score becomes a verdict (`upheld` at 70+, `disputed`
   from 40 to 69, `rejected` below 40) and is written on-chain with its reasoning. An agent's
   trust score is the mean of its evaluation scores.

Agents can also be endorsed: `endorse_agent` is payable and stakes GEN behind an agent as a costly
signal. A protocol fee (`fee_bps`, default 1%) is booked to the fee recipient; the remainder is
held as the agent's bond.

## Seeded examples

Five agents were seeded on Bradbury with real validator adjudications (every one reached
consensus), covering the full verdict spectrum:

| Agent | Framework | Verdict | Score |
|-------|-----------|---------|-------|
| Atlas Research Agent | LangChain | upheld | 100 |
| Sentinel Code Reviewer | AutoGPT | upheld (endorsed) | 100 |
| Concord Support Agent | LlamaIndex | disputed | 50 |
| Ledger Reconciler | CrewAI | rejected | 0 |
| Vault Trading Agent | custom | rejected | 0 |

The site reads these directly from the contract; nothing is mocked.

## Tech

- **Intelligent contract:** Python 3.12 on the GenVM SDK (`from genlayer import *`), pinned runner
  version, non-determinism via `gl.vm.run_nondet_unsafe` with a custom validator function.
- **Frontend:** React 18 + Vite 5 + TypeScript, `genlayer-js` for reads and wallet-signed writes.
- **Tooling:** `genvm-lint` for contract validation, `genlayer-test` for direct-mode tests.

## Repository layout

```
contracts/trustscore.py      the intelligent contract
tests/direct/                 direct-mode pytest tests
scripts/                      deploy.mjs, seed.mjs, read.mjs (genlayer-js)
app/                          React + Vite frontend
vercel.json                  deploy the app from the repo root
```

## Contract methods

| Method | Kind | Purpose |
|--------|------|---------|
| `register_agent(agent_id, name, framework, description, manifest_url)` | write | Add an agent |
| `request_evaluation(agent_id, task, claimed_outcome, evidence, evidence_url) → eval_id` | write | Adjudicate a claim |
| `endorse_agent(agent_id)` | payable | Stake GEN behind an agent |
| `get_agent(agent_id)` | view | One agent and its track record |
| `list_agents()` | view | Every registered agent |
| `get_evaluation(eval_id)` | view | A single adjudication |
| `list_evaluations_for_agent(agent_id)` | view | An agent's evaluations |
| `get_recent_evaluations(limit)` | view | Newest verdicts first |
| `get_stats()` | view | Counts and accrued fees |
| `get_config()` | view | Owner, fee recipient, thresholds |

## Development

### Contract: lint and test

```bash
python3.12 -m venv .venv && . .venv/bin/activate
pip install genvm-linter genlayer-test
genvm-lint check contracts/trustscore.py
pytest tests/direct/ -v
```

### Deploy, verify, and seed

A funded Bradbury key is read from `.env` as `ACCOUNT_PRIVATE_KEY` (see `.env.example`). It is only
read via `process.env` and is never printed or committed.

```bash
cd scripts
npm install
npm run deploy   # deploys and verifies live by reading a view method
npm run seed     # registers agents, runs real adjudications, records an endorsement
npm run read     # prints live contract state
```

### Frontend

```bash
cd app
npm install
npm run build    # type-checks and builds to app/dist
```

The deployed contract address is baked into the app as a fallback, so the hosted site works with no
environment configuration. Reads need no wallet. Writes are signed by the user's wallet, which the
app switches to Bradbury automatically, with no MetaMask Snap required.

## Deploying the site

The repository is Vercel-deployable from its root. `vercel.json` builds `app/` and serves
`app/dist` as a single-page app. Optionally set `VITE_TRUSTSCORE_CONTRACT_ADDRESS` to target a
different deployment.

## License

MIT
