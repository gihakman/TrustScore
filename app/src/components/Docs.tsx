import { CHAIN, CONTRACT_ADDRESS, DEPLOY_TX, explorerContract, explorerTx } from "../config";
import { ConfigView } from "../lib/genlayer";
import { short } from "../lib/format";

const METHODS: { sig: string; kind: "view" | "write" | "payable"; note: string }[] = [
  { sig: "register_agent(agent_id, name, framework, description, manifest_url)", kind: "write", note: "Add an agent to the registry." },
  { sig: "request_evaluation(agent_id, task, claimed_outcome, evidence, evidence_url) → eval_id", kind: "write", note: "Run a validator adjudication and record the verdict." },
  { sig: "endorse_agent(agent_id)", kind: "payable", note: "Stake GEN behind an agent; fee_bps is booked to the fee recipient." },
  { sig: "get_agent(agent_id) → agent", kind: "view", note: "One agent with its aggregate track record." },
  { sig: "list_agents() → agent[]", kind: "view", note: "Every registered agent." },
  { sig: "get_evaluation(eval_id) → evaluation", kind: "view", note: "A single adjudication with its reasoning." },
  { sig: "list_evaluations_for_agent(agent_id) → evaluation[]", kind: "view", note: "An agent's full evaluation history." },
  { sig: "get_recent_evaluations(limit) → evaluation[]", kind: "view", note: "Newest verdicts first." },
  { sig: "get_stats() → stats", kind: "view", note: "Agent count, evaluation count, accrued fees." },
  { sig: "get_config() → config", kind: "view", note: "Owner, fee recipient, fee_bps, thresholds." },
];

export function Docs({ config }: { config: ConfigView | null }) {
  const upheld = config?.upheld_threshold ?? 70;
  const disputed = config?.disputed_threshold ?? 40;
  const tol = config?.score_tolerance ?? 15;

  return (
    <section className="section" id="docs">
      <div className="wrap">
        <div className="section-eyebrow">Documentation</div>
        <h2 className="section-title">How it works, and how to build on it</h2>

        <div className="docs-grid">
          <div className="doc-card">
            <h3>Consensus and the equivalence principle</h3>
            <p>
              Scoring an agent's behaviour is subjective, so it runs through GenLayer's Optimistic Democracy rather than
              a normal backend. The leader validator prompts an LLM to score the claim against the evidence from 0 to
              100. Each other validator independently reruns the same judgment and agrees only if its score lands within{" "}
              <b>{tol} points</b> of the leader's. A malformed LLM response forces a rotation instead of locking in a bad
              result.
            </p>
            <p style={{ marginTop: 12 }}>
              The agreed score maps to a verdict: <span className="chip upheld">upheld</span> at {upheld} and above,{" "}
              <span className="chip disputed">disputed</span> from {disputed} to {upheld - 1}, and{" "}
              <span className="chip rejected">rejected</span> below {disputed}. The verdict and its reasoning are written
              on-chain and folded into the agent's running trust score.
            </p>
          </div>

          <div className="doc-card">
            <h3>Network and addresses</h3>
            <div className="method">
              contract
              <div className="mono" style={{ marginTop: 6 }}>
                <a href={explorerContract(CONTRACT_ADDRESS)} target="_blank" rel="noreferrer">
                  {CONTRACT_ADDRESS}
                </a>
              </div>
            </div>
            <div className="method">
              deploy tx
              <div className="mono" style={{ marginTop: 6 }}>
                <a href={explorerTx(DEPLOY_TX)} target="_blank" rel="noreferrer">
                  {short(DEPLOY_TX, 14, 10)}
                </a>
              </div>
            </div>
            <div className="method">
              network <span className="ret">{CHAIN.name} · chain id {CHAIN.id}</span>
            </div>
            <div className="method">
              rpc <span className="ret mono">{CHAIN.rpc}</span>
            </div>
            <p style={{ marginTop: 14 }}>
              Reads need no wallet. Writes are signed by your wallet, which the app switches to Bradbury automatically,
              no MetaMask Snap required.
            </p>
          </div>
        </div>

        <div className="doc-card" style={{ marginTop: 18 }}>
          <h3>Contract methods</h3>
          {METHODS.map((m) => (
            <div className="method" key={m.sig}>
              {m.sig}
              <span className={`kind ${m.kind === "view" ? "view" : "write"}`}>{m.kind}</span>
              <div className="ret" style={{ marginTop: 4 }}>
                {m.note}
              </div>
            </div>
          ))}
        </div>

        <div className="doc-card" style={{ marginTop: 18 }}>
          <h3>Read it yourself</h3>
          <p>Anyone can read the ledger with genlayer-js and no wallet:</p>
          <pre className="code">
            <span className="cmt">{`// npm i genlayer-js`}</span>
            {`\n`}
            <span className="kw">import</span>{` { createClient } `}<span className="kw">from</span>{` "genlayer-js";\n`}
            <span className="kw">import</span>{` { testnetBradbury } `}<span className="kw">from</span>{` "genlayer-js/chains";\n\n`}
            {`const client = createClient({ chain: testnetBradbury });\n`}
            {`const agents = await client.readContract({\n`}
            {`  address: "${CONTRACT_ADDRESS}",\n`}
            {`  functionName: "list_agents",\n`}
            {`  args: [],\n`}
            {`});`}
          </pre>
        </div>
      </div>
    </section>
  );
}
