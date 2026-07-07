import { AgentView } from "../lib/genlayer";
import { genFromWei, short, timeAgo } from "../lib/format";
import { explorerAddress } from "../config";

function VerdictBar({ a }: { a: AgentView }) {
  const total = a.upheld + a.disputed + a.rejected || 1;
  const pct = (n: number) => `${(n / total) * 100}%`;
  return (
    <div className="verdict-bar" title={`${a.upheld} upheld · ${a.disputed} disputed · ${a.rejected} rejected`}>
      <span style={{ width: pct(a.upheld), background: "var(--upheld)" }} />
      <span style={{ width: pct(a.disputed), background: "var(--disputed)" }} />
      <span style={{ width: pct(a.rejected), background: "var(--rejected)" }} />
    </div>
  );
}

function scoreColor(score: number, total: number) {
  if (total === 0) return "var(--muted)";
  if (score >= 70) return "var(--upheld)";
  if (score >= 40) return "var(--disputed)";
  return "var(--rejected)";
}

export function Registry({ agents }: { agents: AgentView[] }) {
  return (
    <section className="section" id="registry">
      <div className="wrap">
        <div className="section-eyebrow">Live registry</div>
        <h2 className="section-title">Agents on record</h2>
        <p className="section-lead">
          Every card is read live from the contract on Bradbury. The trust score is the mean outcome-match score across
          an agent's adjudicated evaluations.
        </p>

        {agents.length === 0 ? (
          <div className="empty">No agents registered yet.</div>
        ) : (
          <div className="grid">
            {agents.map((a) => (
              <div className="agent-card" key={a.agent_id}>
                <div className="agent-top">
                  <div>
                    <div className="agent-name">{a.name}</div>
                    <div className="mono" style={{ color: "var(--faint)", fontSize: 12, marginTop: 4 }}>
                      {a.agent_id}
                    </div>
                  </div>
                  <span className="agent-fw">{a.framework || "agent"}</span>
                </div>

                <div className="agent-desc">{a.description}</div>

                <div className="score-ring">
                  <div>
                    <span className="score-num" style={{ color: scoreColor(a.trust_score, a.total_evaluations) }}>
                      {a.total_evaluations === 0 ? "·" : a.trust_score}
                    </span>
                    {a.total_evaluations > 0 && <span className="score-max"> / 100</span>}
                  </div>
                  <div>
                    <div className="score-lbl">Trust score</div>
                    <div className="mono" style={{ fontSize: 12, color: "var(--muted)", marginTop: 3 }}>
                      {a.total_evaluations} evaluation{a.total_evaluations === 1 ? "" : "s"}
                    </div>
                  </div>
                </div>

                <VerdictBar a={a} />

                <div className="agent-meta">
                  <span>
                    {a.upheld}✓ · {a.disputed}~ · {a.rejected}✗
                  </span>
                  <span>
                    {a.endorsements > 0
                      ? `${genFromWei(a.bond_wei)} GEN bonded · ${a.endorsements}★`
                      : "no endorsements"}
                  </span>
                </div>
                <div className="agent-meta">
                  <a href={explorerAddress(a.owner)} target="_blank" rel="noreferrer">
                    owner {short(a.owner)}
                  </a>
                  <span>{timeAgo(a.registered_at)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
