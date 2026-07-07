// GenLayer client wiring for the browser.
//
// - readClient  : talks to the Bradbury RPC directly, no wallet needed.
// - writeClient : signs through the injected wallet (window.ethereum), no Snaps.
//
// Reads use retry + backoff and are never fired in a burst, to stay within
// gen_call rate limits.

import { createClient } from "genlayer-js";
import { testnetBradbury } from "genlayer-js/chains";
import { CONTRACT_ADDRESS } from "../config";

export type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] | object }) => Promise<unknown>;
  on?: (event: string, handler: (...args: any[]) => void) => void;
  removeListener?: (event: string, handler: (...args: any[]) => void) => void;
};

export function getInjectedProvider(): Eip1193Provider | null {
  const eth = (window as any).ethereum;
  return eth ?? null;
}

// Single shared read client.
let _readClient: ReturnType<typeof createClient> | null = null;
export function readClient() {
  if (!_readClient) {
    _readClient = createClient({ chain: testnetBradbury });
  }
  return _readClient;
}

export function writeClient(address: `0x${string}`) {
  const provider = getInjectedProvider();
  if (!provider) throw new Error("No browser wallet found. Install MetaMask or a compatible wallet.");
  return createClient({
    chain: testnetBradbury,
    account: address,
    // genlayer-js signs the consensus-contract transaction through this provider.
    provider: provider as any,
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Wrap a read with retry/backoff for transient RPC errors.
export async function withRetry<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const msg = String((err as any)?.message ?? err);
      const transient = /(-32429|429|rate|internal error|circuit breaker|transient|timeout|fetch)/i.test(msg);
      if (!transient || i === tries - 1) throw err;
      await sleep(700 * Math.pow(2, i));
    }
  }
  throw lastErr;
}

// ---- typed reads ---------------------------------------------------------

export type AgentView = {
  agent_id: string;
  owner: string;
  name: string;
  framework: string;
  description: string;
  manifest_url: string;
  registered_at: string;
  total_evaluations: number;
  upheld: number;
  disputed: number;
  rejected: number;
  trust_score: number;
  endorsements: number;
  bond_wei: string;
};

export type EvaluationView = {
  eval_id: string;
  agent_id: string;
  requester: string;
  task: string;
  claimed_outcome: string;
  evidence: string;
  evidence_url: string;
  score: number;
  verdict: "upheld" | "disputed" | "rejected";
  reasoning: string;
  created_at: string;
};

export type StatsView = {
  total_agents: number;
  total_evaluations: number;
  fees_accrued_wei: string;
};

export type ConfigView = {
  owner: string;
  fee_recipient: string;
  fee_bps: number;
  score_tolerance: number;
  upheld_threshold: number;
  disputed_threshold: number;
};

function read<T>(functionName: string, args: unknown[] = []) {
  return withRetry(
    () =>
      readClient().readContract({
        address: CONTRACT_ADDRESS,
        functionName,
        args: args as any,
      }) as Promise<T>
  );
}

export const api = {
  stats: () => read<StatsView>("get_stats"),
  config: () => read<ConfigView>("get_config"),
  listAgents: () => read<AgentView[]>("list_agents"),
  agent: (id: string) => read<AgentView>("get_agent", [id]),
  recent: (limit: number) => read<EvaluationView[]>("get_recent_evaluations", [limit]),
  evalsForAgent: (id: string) => read<EvaluationView[]>("list_evaluations_for_agent", [id]),
};
