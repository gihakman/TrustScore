// Static configuration. The deployed contract address is baked in as a fallback
// so the hosted site works with no environment configuration. An env override is
// supported for local development or redeploys.

export const CONTRACT_ADDRESS = (
  import.meta.env.VITE_TRUSTSCORE_CONTRACT_ADDRESS ||
  "0x560722EeCf2C399051FC6A6A4774eddB89affe59"
) as `0x${string}`;

export const DEPLOY_TX =
  "0xe156f0c0d26ad3632db37bcd739e3a1fb3fb313d73775d826f43b752056929a9";

export const REPO_URL = "https://github.com/gihakman/TrustScore";

export const CHAIN = {
  id: 4221,
  name: "Testnet Bradbury",
  slug: "testnetBradbury" as const,
  currency: "GEN",
  rpc: "https://rpc-bradbury.genlayer.com",
  explorer: "https://explorer-bradbury.genlayer.com",
};

export const explorerTx = (hash: string) => `${CHAIN.explorer}/tx/${hash}`;
export const explorerContract = (addr: string) => `${CHAIN.explorer}/contracts/${addr}`;
export const explorerAddress = (addr: string) => `${CHAIN.explorer}/address/${addr}`;

// Thresholds mirror the on-chain contract (get_config also returns them).
export const UPHELD_THRESHOLD = 70;
export const DISPUTED_THRESHOLD = 40;
