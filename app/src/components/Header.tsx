import { Logo } from "./Logo";
import { Wallet } from "../hooks/useWallet";
import { CHAIN, CONTRACT_ADDRESS, explorerContract } from "../config";
import { short } from "../lib/format";

export function Header({ wallet }: { wallet: Wallet }) {
  const { status, address, onCorrectChain } = wallet;

  return (
    <header className="header" id="top">
      <div className="wrap header-inner">
        <Logo />
        <nav>
          <a href="#how">How it works</a>
          <a href="#registry">Registry</a>
          <a href="#adjudications">Adjudications</a>
          <a href="#console">Console</a>
          <a href="#docs">Docs</a>
        </nav>
        <div className="header-right">
          <a
            className="netbadge"
            href={explorerContract(CONTRACT_ADDRESS)}
            target="_blank"
            rel="noreferrer"
            title="View the deployed contract on the Bradbury explorer"
            style={{ borderBottom: "none" }}
          >
            <span className="dot" />
            {CHAIN.name}
          </a>
          {status === "connected" && address ? (
            <button
              className="btn"
              onClick={wallet.disconnect}
              title={onCorrectChain ? address : "Wallet is not on Bradbury"}
            >
              <span className="dot" style={{ background: onCorrectChain ? "var(--upheld)" : "var(--disputed)" }} />
              <span className="mono">{short(address)}</span>
            </button>
          ) : (
            <button className="btn btn-primary" onClick={wallet.connect} disabled={status === "connecting"}>
              {status === "connecting" ? "Connecting…" : "Connect wallet"}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
