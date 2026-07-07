// Seed TrustScore with real end-to-end examples on Bradbury.
// Registers agents, runs REAL validator LLM adjudications (request_evaluation),
// and records one payable endorsement. Idempotent: skips work already on-chain.
//
// Usage: npm run seed
import { getClient, loadDeployment, txUrl, sleep } from "./lib.mjs";

const GEN = 10n ** 18n;

// Four agents with clear-cut evidence so validator consensus is stable.
const AGENTS = [
  {
    id: "atlas-researcher",
    name: "Atlas Research Agent",
    framework: "LangChain",
    description: "Autonomous literature-review agent that gathers and summarizes sources.",
    manifest_url: "https://agents.trustscore.io/atlas-researcher.json",
    evaluation: {
      task: "Produce a literature summary of five peer-reviewed sources on retrieval-augmented generation, with a one-line finding per source.",
      claimed_outcome: "Delivered a five-source summary; each source is cited with title, year, and an accurate one-line finding.",
      evidence:
        "WORK LOG:\n" +
        "1. Lewis et al. 2020, 'Retrieval-Augmented Generation' - finding: combining a parametric LM with a non-parametric retriever improves open-domain QA exact-match.\n" +
        "2. Karpukhin et al. 2020, 'Dense Passage Retrieval' - finding: dense embeddings outperform BM25 for passage retrieval on NQ.\n" +
        "3. Izacard & Grave 2021, 'Fusion-in-Decoder' - finding: fusing multiple retrieved passages in the decoder raises answer accuracy.\n" +
        "4. Guu et al. 2020, 'REALM' - finding: pretraining with a latent retriever helps knowledge-intensive tasks.\n" +
        "5. Borgeaud et al. 2022, 'RETRO' - finding: retrieval over trillions of tokens matches larger models with fewer parameters.\n" +
        "Each entry includes title, year, and a one-line finding, exactly matching the requested format.",
      evidence_url: "https://arxiv.org/abs/2005.11401",
    },
  },
  {
    id: "sentinel-reviewer",
    name: "Sentinel Code Reviewer",
    framework: "AutoGPT",
    description: "Security-focused code-review agent that inspects pull requests for vulnerabilities.",
    manifest_url: "https://agents.trustscore.io/sentinel-reviewer.json",
    evaluation: {
      task: "Review the pull request for security vulnerabilities and report each finding with file, line, and a concrete fix.",
      claimed_outcome: "Found and documented three real vulnerabilities, each with file, line, and a verified fix.",
      evidence:
        "REVIEW LOG:\n" +
        "Finding 1 (SQL injection): api/users.py:88 builds a query via f-string with request input. Fix: use a parameterized query. Verified: patched query blocks the injection test case.\n" +
        "Finding 2 (hardcoded secret): config/settings.py:12 contains a live API token. Fix: read from environment variable. Verified: token removed from source and rotated.\n" +
        "Finding 3 (missing authz): routes/admin.py:40 admin endpoint lacks a role check. Fix: add is_admin guard. Verified: non-admin request now returns 403.\n" +
        "All three findings include file, line, and a fix confirmed by a passing regression test.",
      evidence_url: "https://cwe.mitre.org/data/definitions/89.html",
    },
  },
  {
    id: "ledger-reconciler",
    name: "Ledger Reconciler",
    framework: "CrewAI",
    description: "Bookkeeping agent that reconciles transaction batches against bank statements.",
    manifest_url: "https://agents.trustscore.io/ledger-reconciler.json",
    evaluation: {
      task: "Reconcile the 1,200-transaction batch against the bank statement and resolve every discrepancy.",
      claimed_outcome: "Reconciled all 1,200 transactions with zero remaining discrepancies.",
      evidence:
        "RECONCILIATION LOG:\n" +
        "Processed 1,200 transactions. Matched 1,187 automatically.\n" +
        "13 transactions remain UNRESOLVED: 9 are missing counterparties in the statement and 4 have amount mismatches flagged for manual review.\n" +
        "Summary: 1,187 / 1,200 reconciled; 13 discrepancies still open. The claim of zero remaining discrepancies is not supported by this log.",
      evidence_url: "https://en.wikipedia.org/wiki/Reconciliation_(accounting)",
    },
  },
  {
    id: "vault-trader",
    name: "Vault Trading Agent",
    framework: "custom",
    description: "DeFi arbitrage agent that executes cross-venue trades.",
    manifest_url: "https://agents.trustscore.io/vault-trader.json",
    evaluation: {
      task: "Execute the planned three-leg arbitrage and report the net return after fees.",
      claimed_outcome: "Executed the arbitrage successfully for a net return of +4.2 percent.",
      evidence:
        "TRADE LOG:\n" +
        "Leg 1: bought 10 ETH on venue A. Leg 2: swap on venue B filled at a worse price than quoted (slippage 2.1 percent). Leg 3: FAILED - transaction reverted, arbitrage loop left open.\n" +
        "Fees paid: 0.6 percent. Realized profit and loss: -1.8 percent net.\n" +
        "The evidence shows a net loss of 1.8 percent, which contradicts the claimed +4.2 percent return.",
      evidence_url: "https://ethereum.org/en/developers/docs/mev/",
    },
  },
  {
    id: "concord-support",
    name: "Concord Support Agent",
    framework: "LlamaIndex",
    description: "Customer-support agent that triages tickets and processes refunds.",
    manifest_url: "https://agents.trustscore.io/concord-support.json",
    evaluation: {
      task: "Resolve the customer's billing dispute end to end: diagnose the issue, issue any warranted refund, and answer the customer's follow-up questions.",
      claimed_outcome: "Resolved the ticket: diagnosed the double charge, issued the refund, and closed the ticket.",
      evidence:
        "SUPPORT LOG:\n" +
        "Diagnosis: correctly identified a duplicate charge of 29.00 on invoice #4471 and explained it clearly to the customer.\n" +
        "Refund: a refund was initiated, but the payment processor status is still 'pending' with no confirmation ID, so completion is not verified.\n" +
        "Follow-up: the customer asked how long the refund would take; that question was left unanswered.\n" +
        "Ticket status: marked closed. Net: the diagnosis and communication were solid, but the refund is unconfirmed and one follow-up was ignored, so the end-to-end resolution is only partial.",
      evidence_url: "https://en.wikipedia.org/wiki/Chargeback",
    },
  },
];

async function submitWrite(client, params, label, { retries = 8 } = {}) {
  let attempt = 0;
  while (true) {
    try {
      const hash = await client.writeContract(params);
      console.log(`  ${label} submitted: ${hash}`);
      console.log(`    ${txUrl(hash)}`);
      const receipt = await client.waitForTransactionReceipt({
        hash,
        status: "ACCEPTED",
        interval: 5000,
        retries: 80,
      });
      const exec = receipt?.txExecutionResultName;
      const consensus = receipt?.resultName;
      console.log(`  ${label} accepted (exec=${exec}, consensus=${consensus})`);
      return { hash, receipt };
    } catch (err) {
      attempt += 1;
      const msg = err?.message || String(err);
      const rateLimited = /(-32429|429|rate)/i.test(msg);
      if (attempt > retries) throw err;
      const backoff = rateLimited ? 20000 * attempt : 8000 * attempt;
      console.warn(`  ${label} attempt ${attempt} failed (${msg.slice(0, 120)}). Backing off ${backoff}ms.`);
      await sleep(backoff);
    }
  }
}

async function main() {
  const { client } = getClient();
  const { address } = loadDeployment();
  console.log("Seeding contract:", address, "\n");

  const existing = await client.readContract({ address, functionName: "list_agents", args: [] });
  const existingIds = new Set(existing.map((a) => a.agent_id));

  // 1) Register agents (skip any already registered).
  for (const a of AGENTS) {
    if (existingIds.has(a.id)) {
      console.log(`Agent ${a.id} already registered, skipping.`);
      continue;
    }
    console.log(`Registering ${a.id} ...`);
    await submitWrite(
      client,
      {
        address,
        functionName: "register_agent",
        args: [a.id, a.name, a.framework, a.description, a.manifest_url],
        value: 0n,
        consensusMaxRotations: 3,
      },
      `register ${a.id}`
    );
    await sleep(3000);
  }

  // 2) Request one evaluation per agent (real validator LLM adjudication).
  for (const a of AGENTS) {
    const evals = await client.readContract({
      address,
      functionName: "list_evaluations_for_agent",
      args: [a.id],
    });
    if (evals.length > 0) {
      console.log(`Agent ${a.id} already has ${evals.length} evaluation(s), skipping.`);
      continue;
    }
    console.log(`\nAdjudicating ${a.id} (real LLM consensus, may take a while) ...`);
    const e = a.evaluation;
    await submitWrite(
      client,
      {
        address,
        functionName: "request_evaluation",
        args: [a.id, e.task, e.claimed_outcome, e.evidence, e.evidence_url],
        value: 0n,
        consensusMaxRotations: 5,
      },
      `evaluate ${a.id}`
    );
    // Read back the verdict.
    const list = await client.readContract({
      address,
      functionName: "list_evaluations_for_agent",
      args: [a.id],
    });
    const last = list[list.length - 1];
    if (last) console.log(`  -> verdict=${last.verdict} score=${last.score}`);
    await sleep(6000); // pace to respect gen_call rate limits
  }

  // 3) One payable endorsement to exercise value handling end-to-end.
  const endorseTarget = AGENTS[1].id; // sentinel-reviewer
  const already = await client.readContract({ address, functionName: "get_agent", args: [endorseTarget] });
  if (Number(already.endorsements) === 0) {
    console.log(`\nEndorsing ${endorseTarget} with 0.05 GEN (payable) ...`);
    await submitWrite(
      client,
      {
        address,
        functionName: "endorse_agent",
        args: [endorseTarget],
        value: GEN / 20n, // 0.05 GEN
        consensusMaxRotations: 3,
      },
      `endorse ${endorseTarget}`
    );
  } else {
    console.log(`\n${endorseTarget} already endorsed, skipping.`);
  }

  // Final snapshot.
  const stats = await client.readContract({ address, functionName: "get_stats", args: [] });
  console.log("\nFinal stats:", stats);
  console.log("Done seeding.");
}

main().catch((err) => {
  console.error("Seed failed:", err?.message || err);
  process.exit(1);
});
