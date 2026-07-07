// Shared helpers for the TrustScore deploy / verify / seed scripts.
// The funded Bradbury key is read only from process.env (Node --env-file=.env).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createClient, createAccount } from "genlayer-js";
import { testnetBradbury } from "genlayer-js/chains";

const __dirname = dirname(fileURLToPath(import.meta.url));

export const ROOT = resolve(__dirname, "..");
export const CONTRACT_PATH = resolve(ROOT, "contracts/trustscore.py");
export const DEPLOYMENT_PATH = resolve(__dirname, "deployment.json");
export const EXPLORER = "https://explorer-bradbury.genlayer.com";

export function requirePrivateKey() {
  const pk = process.env.ACCOUNT_PRIVATE_KEY;
  if (!pk || !pk.startsWith("0x") || pk.length < 40) {
    throw new Error(
      "ACCOUNT_PRIVATE_KEY missing or malformed. Set it in .env and run with node --env-file=.env."
    );
  }
  return pk;
}

export function getClient() {
  const account = createAccount(requirePrivateKey());
  const client = createClient({ chain: testnetBradbury, account });
  return { client, account };
}

export function readContractCode() {
  return readFileSync(CONTRACT_PATH, "utf-8");
}

export function saveDeployment(record) {
  writeFileSync(DEPLOYMENT_PATH, JSON.stringify(record, null, 2) + "\n");
}

export function loadDeployment() {
  if (process.env.TRUSTSCORE_CONTRACT_ADDRESS) {
    return { address: process.env.TRUSTSCORE_CONTRACT_ADDRESS };
  }
  if (existsSync(DEPLOYMENT_PATH)) {
    return JSON.parse(readFileSync(DEPLOYMENT_PATH, "utf-8"));
  }
  throw new Error(
    "No deployment found. Run `npm run deploy` first or set TRUSTSCORE_CONTRACT_ADDRESS."
  );
}

export function txUrl(hash) {
  return `${EXPLORER}/tx/${hash}`;
}

// Sleep helper for pacing to respect gen_call rate limits.
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
