import { useCallback, useEffect, useState } from "react";
import { api, AgentView, EvaluationView, StatsView, ConfigView } from "../lib/genlayer";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type ContractData = {
  stats: StatsView | null;
  config: ConfigView | null;
  agents: AgentView[];
  recent: EvaluationView[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

export function useContractData(): ContractData {
  const [stats, setStats] = useState<StatsView | null>(null);
  const [config, setConfig] = useState<ConfigView | null>(null);
  const [agents, setAgents] = useState<AgentView[]>([]);
  const [recent, setRecent] = useState<EvaluationView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load sequentially with small gaps so we never fire a burst of gen_call reads.
  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStats(await api.stats());
      await sleep(150);
      setConfig(await api.config());
      await sleep(150);
      setAgents(await api.listAgents());
      await sleep(150);
      setRecent(await api.recent(12));
    } catch (err: any) {
      setError(err?.shortMessage || err?.message || "Failed to read the contract.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { stats, config, agents, recent, loading, error, refresh };
}
