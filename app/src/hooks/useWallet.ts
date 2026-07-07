import { useCallback, useEffect, useState } from "react";
import { getInjectedProvider, writeClient } from "../lib/genlayer";
import { CHAIN } from "../config";

export type WalletStatus = "disconnected" | "connecting" | "connected";

export type Wallet = {
  address: `0x${string}` | null;
  chainId: number | null;
  status: WalletStatus;
  error: string | null;
  hasProvider: boolean;
  onCorrectChain: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  ensureChain: () => Promise<void>;
  getWriteClient: () => Promise<ReturnType<typeof writeClient>>;
};

const hexToNum = (v: unknown): number | null => {
  if (typeof v === "string") return parseInt(v, 16);
  if (typeof v === "number") return v;
  return null;
};

export function useWallet(): Wallet {
  const [address, setAddress] = useState<`0x${string}` | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [status, setStatus] = useState<WalletStatus>("disconnected");
  const [error, setError] = useState<string | null>(null);

  const provider = getInjectedProvider();
  const hasProvider = !!provider;

  const refreshChain = useCallback(async () => {
    if (!provider) return;
    try {
      const id = await provider.request({ method: "eth_chainId" });
      setChainId(hexToNum(id));
    } catch {
      /* ignore */
    }
  }, [provider]);

  const ensureChain = useCallback(async () => {
    if (!address) throw new Error("Connect a wallet first.");
    // genlayer-js switches/adds the Bradbury network in the wallet (no Snaps).
    const client = writeClient(address);
    await client.connect(CHAIN.slug);
    await refreshChain();
  }, [address, refreshChain]);

  const connect = useCallback(async () => {
    setError(null);
    if (!provider) {
      setError("No browser wallet found. Install MetaMask or a compatible wallet.");
      return;
    }
    setStatus("connecting");
    try {
      const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
      const acct = accounts?.[0] as `0x${string}` | undefined;
      if (!acct) throw new Error("No account authorized.");
      setAddress(acct);
      // Ask the wallet to switch to / add Bradbury.
      const client = writeClient(acct);
      await client.connect(CHAIN.slug);
      await refreshChain();
      setStatus("connected");
    } catch (err: any) {
      setStatus("disconnected");
      setError(err?.shortMessage || err?.message || "Failed to connect wallet.");
    }
  }, [provider, refreshChain]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setStatus("disconnected");
    setError(null);
  }, []);

  const getWriteClient = useCallback(async () => {
    if (!address) throw new Error("Connect a wallet first.");
    const client = writeClient(address);
    await client.connect(CHAIN.slug); // make sure the wallet is on Bradbury before signing
    return client;
  }, [address]);

  // React to wallet-side account and chain changes.
  useEffect(() => {
    if (!provider?.on) return;
    const onAccounts = (accts: string[]) => {
      if (!accts || accts.length === 0) {
        setAddress(null);
        setStatus("disconnected");
      } else {
        setAddress(accts[0] as `0x${string}`);
        setStatus("connected");
      }
    };
    const onChain = (id: string) => setChainId(hexToNum(id));
    provider.on("accountsChanged", onAccounts);
    provider.on("chainChanged", onChain);
    return () => {
      provider.removeListener?.("accountsChanged", onAccounts);
      provider.removeListener?.("chainChanged", onChain);
    };
  }, [provider]);

  return {
    address,
    chainId,
    status,
    error,
    hasProvider,
    onCorrectChain: chainId === CHAIN.id,
    connect,
    disconnect,
    ensureChain,
    getWriteClient,
  };
}
