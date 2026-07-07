import { useState } from "react";
import { Wallet } from "../hooks/useWallet";
import { useTx } from "../hooks/useTx";
import { TxStatus } from "./TxStatus";
import { AgentView } from "../lib/genlayer";
import { CONTRACT_ADDRESS } from "../config";
import { sampleAgent, evaluationSamples, sampleEndorseAmount } from "../lib/examples";
import { verdictColor } from "../lib/format";

type Tab = "register" | "evaluate" | "endorse";

function parseGenToWei(input: string): bigint {
  const s = input.trim();
  if (!s || Number.isNaN(Number(s))) throw new Error("Enter a valid GEN amount.");
  const [whole, frac = ""] = s.split(".");
  const fracPadded = (frac + "0".repeat(18)).slice(0, 18);
  return BigInt(whole || "0") * 10n ** 18n + BigInt(fracPadded || "0");
}

export function Console({
  wallet,
  agents,
  onDone,
}: {
  wallet: Wallet;
  agents: AgentView[];
  onDone: () => void;
}) {
  const [tab, setTab] = useState<Tab>("register");
  const tx = useTx();

  const connected = wallet.status === "connected" && !!wallet.address;

  // form state
  const [reg, setReg] = useState({ id: "", name: "", framework: "", description: "", manifest_url: "" });
  const firstAgent = agents[0]?.agent_id ?? "";
  const [evalForm, setEvalForm] = useState({
    agent_id: firstAgent,
    task: "",
    claimed_outcome: "",
    evidence: "",
    evidence_url: "",
  });
  const [endorse, setEndorse] = useState({ agent_id: firstAgent, amount: "0.05" });

  const submit = async (action: () => Promise<string>) => {
    tx.reset();
    await tx.run(action, onDone);
  };

  const doRegister = () =>
    submit(async () => {
      const c = await wallet.getWriteClient();
      return (await c.writeContract({
        address: CONTRACT_ADDRESS,
        functionName: "register_agent",
        args: [reg.id.trim(), reg.name, reg.framework, reg.description, reg.manifest_url],
        value: 0n,
        consensusMaxRotations: 3,
      })) as string;
    });

  const doEvaluate = () =>
    submit(async () => {
      const c = await wallet.getWriteClient();
      return (await c.writeContract({
        address: CONTRACT_ADDRESS,
        functionName: "request_evaluation",
        args: [
          evalForm.agent_id,
          evalForm.task,
          evalForm.claimed_outcome,
          evalForm.evidence,
          evalForm.evidence_url,
        ],
        value: 0n,
        consensusMaxRotations: 5,
      })) as string;
    });

  const doEndorse = () =>
    submit(async () => {
      const value = parseGenToWei(endorse.amount);
      const c = await wallet.getWriteClient();
      // Value write: genlayer-js estimates and sets an explicit gas limit on the signed tx.
      return (await c.writeContract({
        address: CONTRACT_ADDRESS,
        functionName: "endorse_agent",
        args: [endorse.agent_id],
        value,
        consensusMaxRotations: 3,
      })) as string;
    });

  const busy = tx.state.phase === "signing" || tx.state.phase === "pending";

  return (
    <div className="console-grid">
      <div className="tabs">
        <button className={`tab ${tab === "register" ? "active" : ""}`} onClick={() => setTab("register")}>
          Register an agent
          <small>write · register_agent</small>
        </button>
        <button className={`tab ${tab === "evaluate" ? "active" : ""}`} onClick={() => setTab("evaluate")}>
          Request an evaluation
          <small>write · request_evaluation · LLM consensus</small>
        </button>
        <button className={`tab ${tab === "endorse" ? "active" : ""}`} onClick={() => setTab("endorse")}>
          Endorse an agent
          <small>payable · endorse_agent</small>
        </button>

        {!connected ? (
          <div className="notice" style={{ marginTop: 14 }}>
            Connect a wallet to submit transactions. Reads work without one.
          </div>
        ) : !wallet.onCorrectChain ? (
          <div className="notice" style={{ marginTop: 14 }}>
            Wallet is not on Bradbury.{" "}
            <a href="#console" onClick={() => wallet.ensureChain()}>
              Switch network
            </a>
            .
          </div>
        ) : null}
        {wallet.error ? (
          <div className="notice" style={{ marginTop: 14, borderLeftColor: "var(--rejected)" }}>
            {wallet.error}
          </div>
        ) : null}
      </div>

      <div className="panel">
        {tab === "register" && (
          <>
            <div className="samples">
              <span className="samples-label">Sample</span>
              <button type="button" className="sample-chip" onClick={() => setReg(sampleAgent())}>
                Load a demo agent
              </button>
            </div>
            <div className="field">
              <label>agent_id</label>
              <input
                value={reg.id}
                onChange={(e) => setReg({ ...reg, id: e.target.value })}
                placeholder="unique-agent-handle"
              />
              <div className="hint">A unique, human-readable handle. Cannot be reused.</div>
            </div>
            <div className="field">
              <label>name</label>
              <input value={reg.name} onChange={(e) => setReg({ ...reg, name: e.target.value })} placeholder="My Agent" />
            </div>
            <div className="field">
              <label>framework</label>
              <input
                value={reg.framework}
                onChange={(e) => setReg({ ...reg, framework: e.target.value })}
                placeholder="LangChain, CrewAI, AutoGPT, custom…"
              />
            </div>
            <div className="field">
              <label>description</label>
              <input
                value={reg.description}
                onChange={(e) => setReg({ ...reg, description: e.target.value })}
                placeholder="What the agent does"
              />
            </div>
            <div className="field">
              <label>manifest_url</label>
              <input
                value={reg.manifest_url}
                onChange={(e) => setReg({ ...reg, manifest_url: e.target.value })}
                placeholder="https://…"
              />
            </div>
            <button
              className="btn btn-primary"
              disabled={!connected || busy || !reg.id.trim()}
              onClick={doRegister}
            >
              {busy ? "Working…" : "Register agent"}
            </button>
          </>
        )}

        {tab === "evaluate" && (
          <>
            <div className="samples">
              <span className="samples-label">Samples</span>
              {evaluationSamples.map((s) => (
                <button
                  type="button"
                  key={s.label}
                  className="sample-chip"
                  title={`Expected verdict: ${s.expect}`}
                  onClick={() =>
                    setEvalForm({
                      ...evalForm,
                      task: s.task,
                      claimed_outcome: s.claimed_outcome,
                      evidence: s.evidence,
                      evidence_url: s.evidence_url,
                    })
                  }
                >
                  <span className="vd" style={{ background: verdictColor(s.expect) }} />
                  {s.label}
                </button>
              ))}
            </div>
            <div className="field">
              <label>agent_id</label>
              <select value={evalForm.agent_id} onChange={(e) => setEvalForm({ ...evalForm, agent_id: e.target.value })}>
                {agents.length === 0 && <option value="">no agents yet</option>}
                {agents.map((a) => (
                  <option key={a.agent_id} value={a.agent_id}>
                    {a.agent_id} · {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>task</label>
              <input
                value={evalForm.task}
                onChange={(e) => setEvalForm({ ...evalForm, task: e.target.value })}
                placeholder="What the agent was asked to do"
              />
            </div>
            <div className="field">
              <label>claimed_outcome</label>
              <input
                value={evalForm.claimed_outcome}
                onChange={(e) => setEvalForm({ ...evalForm, claimed_outcome: e.target.value })}
                placeholder="What the agent claims it achieved"
              />
            </div>
            <div className="field">
              <label>evidence</label>
              <textarea
                value={evalForm.evidence}
                onChange={(e) => setEvalForm({ ...evalForm, evidence: e.target.value })}
                placeholder="The agent's work log / artifacts. Validators judge the claim against this."
              />
            </div>
            <div className="field">
              <label>evidence_url (optional reference)</label>
              <input
                value={evalForm.evidence_url}
                onChange={(e) => setEvalForm({ ...evalForm, evidence_url: e.target.value })}
                placeholder="https://…"
              />
            </div>
            <div className="notice">
              This runs a live GenLayer adjudication: validators each score the claim against the evidence and reach
              consensus. It can take a little longer than an ordinary transaction.
            </div>
            <button
              className="btn btn-primary"
              style={{ marginTop: 14 }}
              disabled={!connected || busy || !evalForm.agent_id || !evalForm.task.trim()}
              onClick={doEvaluate}
            >
              {busy ? "Adjudicating…" : "Request evaluation"}
            </button>
          </>
        )}

        {tab === "endorse" && (
          <>
            <div className="samples">
              <span className="samples-label">Sample</span>
              <button
                type="button"
                className="sample-chip"
                onClick={() => setEndorse({ ...endorse, amount: sampleEndorseAmount })}
              >
                Use {sampleEndorseAmount} GEN
              </button>
            </div>
            <div className="field">
              <label>agent_id</label>
              <select value={endorse.agent_id} onChange={(e) => setEndorse({ ...endorse, agent_id: e.target.value })}>
                {agents.length === 0 && <option value="">no agents yet</option>}
                {agents.map((a) => (
                  <option key={a.agent_id} value={a.agent_id}>
                    {a.agent_id} · {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>amount (GEN)</label>
              <input
                value={endorse.amount}
                onChange={(e) => setEndorse({ ...endorse, amount: e.target.value })}
                placeholder="0.05"
              />
              <div className="hint">
                Endorsing stakes GEN behind an agent as a costly signal. A protocol fee (fee_bps) is recorded for the
                fee recipient; the rest is held as the agent's bond.
              </div>
            </div>
            <button
              className="btn btn-primary"
              disabled={!connected || busy || !endorse.agent_id}
              onClick={doEndorse}
            >
              {busy ? "Working…" : "Endorse agent"}
            </button>
          </>
        )}

        <TxStatus state={tx.state} />
      </div>
    </div>
  );
}
