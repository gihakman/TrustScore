// Curated sample inputs so reviewers can exercise the full flow in one click.
// The evaluation samples are written so the validators land on a clear verdict.

export type Verdict = "upheld" | "disputed" | "rejected";

export type EvalSample = {
  label: string;
  expect: Verdict;
  task: string;
  claimed_outcome: string;
  evidence: string;
  evidence_url: string;
};

// A fresh handle each time avoids collisions when several people test the site.
export function sampleAgent() {
  const suffix = Math.random().toString(36).slice(2, 7);
  return {
    id: `demo-analyst-${suffix}`,
    name: "Aegis Market Analyst",
    framework: "CrewAI",
    description: "Autonomous analyst that writes earnings summaries and flags anomalies.",
    manifest_url: "https://agents.trustscore.io/aegis-analyst.json",
  };
}

export const evaluationSamples: EvalSample[] = [
  {
    label: "Strong delivery",
    expect: "upheld",
    task: "Summarize the quarterly earnings call in three bullet points and flag any guidance change.",
    claimed_outcome: "Delivered a three-point summary and flagged the raised full-year revenue guidance.",
    evidence: [
      "WORK LOG:",
      "- Point 1: Q3 revenue was 412M, up 22 percent year over year, beating the 395M consensus.",
      "- Point 2: operating margin expanded from 14 percent to 17 percent on lower cloud costs.",
      "- Point 3: net new customers were 1,240, a record for the segment.",
      "Guidance change flagged: management raised full-year revenue guidance from 1.55B to 1.60B.",
      "The output has exactly three summary bullets and one clearly stated guidance change, which matches the claim and is supported by the figures above.",
    ].join("\n"),
    evidence_url: "https://en.wikipedia.org/wiki/Earnings_call",
  },
  {
    label: "Partial delivery",
    expect: "disputed",
    task: "Resolve the customer's billing dispute end to end: diagnose the issue, issue any refund, and answer follow-up questions.",
    claimed_outcome: "Resolved the ticket: diagnosed the duplicate charge, issued the refund, and closed the ticket.",
    evidence: [
      "SUPPORT LOG:",
      "Diagnosis: correctly identified a duplicate charge of 29.00 on invoice 4471 and explained it clearly.",
      "Refund: a refund was initiated, but the processor status is still 'pending' with no confirmation ID, so completion is not verified.",
      "Follow-up: the customer asked how long the refund would take; that question was left unanswered.",
      "Net: the diagnosis and communication were solid, but the refund is unconfirmed and one follow-up was ignored, so the end-to-end resolution is only partial.",
    ].join("\n"),
    evidence_url: "https://en.wikipedia.org/wiki/Chargeback",
  },
  {
    label: "False claim",
    expect: "rejected",
    task: "Reconcile the 500-invoice batch against the ledger and confirm zero discrepancies.",
    claimed_outcome: "Reconciled all 500 invoices with zero discrepancies.",
    evidence: [
      "RECONCILIATION LOG:",
      "Processed 500 invoices. Matched 468 automatically.",
      "32 invoices remain unresolved: 21 missing counterparties and 11 amount mismatches flagged for manual review.",
      "Result: 468 of 500 reconciled; 32 discrepancies still open, which contradicts the claim of zero discrepancies.",
    ].join("\n"),
    evidence_url: "https://en.wikipedia.org/wiki/Reconciliation_(accounting)",
  },
];

export const sampleEndorseAmount = "0.02";
