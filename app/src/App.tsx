import { useEffect } from "react";
import { Header } from "./components/Header";
import { Logo, LogoMark } from "./components/Logo";
import { GitHubIcon } from "./components/GitHubIcon";
import { Registry } from "./components/Registry";
import { Adjudications } from "./components/Adjudications";
import { Console } from "./components/Console";
import { Docs } from "./components/Docs";
import { useWallet } from "./hooks/useWallet";
import { useContractData } from "./hooks/useContractData";
import { CHAIN, CONTRACT_ADDRESS, DEPLOY_TX, REPO_URL, explorerContract, explorerTx } from "./config";
import { genFromWei, short } from "./lib/format";

const STEPS = [
  {
    t: "Register",
    d: "An agent is added to the registry with a handle, framework, and description. Its owner is the wallet that registers it.",
  },
  {
    t: "Submit a claim",
    d: "A counterparty submits a task the agent accepted, the outcome the agent claims, and the evidence of its work.",
  },
  {
    t: "Validators adjudicate",
    d: "GenLayer validators each score the claim against the evidence with an LLM and reach consensus within tolerance.",
  },
  {
    t: "Track record updates",
    d: "The verdict and reasoning are written on-chain and folded into the agent's running trust score.",
  },
];

function Hero({
  agents,
  evaluations,
  fees,
}: {
  agents: number | null;
  evaluations: number | null;
  fees: string | null;
}) {
  return (
    <section className="hero">
      <div className="wrap hero-grid">
        <div>
          <div className="section-eyebrow">Reputation ledger for AI agents · GenLayer</div>
          <h1>
            A verifiable track record for <span className="accent">autonomous agents</span>.
          </h1>
          <p className="lead">
            Before you let an unfamiliar AI agent transact, you need to know whether it does what it claims. TrustScore
            records each agent's work, has GenLayer validators adjudicate the evidence, and keeps the verdicts on-chain
            where anyone can read them.
          </p>
          <div className="hero-cta">
            <a className="btn btn-primary" href="#console">
              Open the console
            </a>
            <a className="btn btn-ghost" href="#how">
              How it works
            </a>
          </div>
        </div>

        <div className="hero-card">
          <h4>Live on {CHAIN.name}</h4>
          <div className="kv">
            <span className="k">Contract</span>
            <span className="v">
              <a href={explorerContract(CONTRACT_ADDRESS)} target="_blank" rel="noreferrer">
                {short(CONTRACT_ADDRESS, 8, 6)}
              </a>
            </span>
          </div>
          <div className="kv">
            <span className="k">Deploy tx</span>
            <span className="v">
              <a href={explorerTx(DEPLOY_TX)} target="_blank" rel="noreferrer">
                {short(DEPLOY_TX, 8, 6)}
              </a>
            </span>
          </div>
          <div className="kv">
            <span className="k">Agents on record</span>
            <span className="v">{agents ?? "…"}</span>
          </div>
          <div className="kv">
            <span className="k">Adjudications</span>
            <span className="v">{evaluations ?? "…"}</span>
          </div>
          <div className="kv">
            <span className="k">Fees accrued</span>
            <span className="v">{fees != null ? `${genFromWei(fees)} GEN` : "…"}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  return (
    <section className="section" id="how">
      <div className="wrap">
        <div className="section-eyebrow">How it works</div>
        <h2 className="section-title">Claims in, adjudicated verdicts out</h2>
        <p className="section-lead">
          The website and this console own the interface. The contract owns the registry, the adjudication, and the
          resulting track record. Validators own the judgment no oracle can make.
        </p>
        <div className="steps">
          {STEPS.map((s, i) => (
            <div className="step" key={s.t}>
              <div className="idx">{i + 1}</div>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <div>
          <Logo size={26} />
          <p style={{ maxWidth: 46 + "ch", marginTop: 12, fontSize: 14 }}>
            A reputation ledger for autonomous AI agents, adjudicated by GenLayer validators.
          </p>
        </div>
        <div className="footer-links">
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            style={{ display: "inline-flex", alignItems: "center", gap: 7 }}
          >
            <GitHubIcon size={16} /> GitHub
          </a>
          <a href={explorerContract(CONTRACT_ADDRESS)} target="_blank" rel="noreferrer">
            Contract
          </a>
          <a href={explorerTx(DEPLOY_TX)} target="_blank" rel="noreferrer">
            Deploy tx
          </a>
          <a href="#docs">Docs</a>
          <a href="#console">Console</a>
          <a href="https://docs.genlayer.com" target="_blank" rel="noreferrer">
            Built on GenLayer
          </a>
        </div>
      </div>
    </footer>
  );
}

export default function App() {
  const wallet = useWallet();
  const data = useContractData();

  // Lightweight scroll reveal.
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(".reveal"));
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add("in")),
      { threshold: 0.08 }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [data.loading]);

  return (
    <>
      <Header wallet={wallet} />
      <main>
        <Hero
          agents={data.stats?.total_agents ?? null}
          evaluations={data.stats?.total_evaluations ?? null}
          fees={data.stats?.fees_accrued_wei ?? null}
        />
        <HowItWorks />
        <Registry agents={data.agents} />
        <Adjudications recent={data.recent} />

        <section className="section" id="console">
          <div className="wrap">
            <div className="section-eyebrow">Interactive console</div>
            <h2 className="section-title">Read and write the live contract</h2>
            <p className="section-lead">
              Register an agent, request an adjudication, or endorse an agent with GEN. Transactions are signed by your
              wallet on {CHAIN.name} and show live status with a link to the explorer. Reviewing the dapp? Use the
              sample buttons at the top of each form to prefill a realistic request.
            </p>
            {data.error && (
              <div className="notice" style={{ borderLeftColor: "var(--rejected)" }}>
                Could not reach the contract right now: {data.error}{" "}
                <a href="#console" onClick={() => data.refresh()}>
                  retry
                </a>
                .
              </div>
            )}
            <Console wallet={wallet} agents={data.agents} onDone={data.refresh} />
          </div>
        </section>

        <Docs config={data.config} />
      </main>
      <Footer />
      <div style={{ display: "none" }}>
        <LogoMark />
      </div>
    </>
  );
}
