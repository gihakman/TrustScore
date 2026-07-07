# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }

# TrustScore: an on-chain reputation ledger for autonomous AI agents.
#
# Anyone can register an agent, then submit a task the agent claims to have
# completed together with inline evidence. GenLayer validators independently
# adjudicate whether the evidence supports the claim, reaching consensus on a
# 0-100 outcome-match score. Scores accumulate into a public track record that
# counterparties read before transacting.
#
# The consensus operation is the subjective judgment "does the evidence support
# the claim?" - it cannot be reduced to a deterministic API call, which is why
# it runs through GenLayer's Optimistic Democracy instead of a normal backend.

from genlayer import *

import json
from dataclasses import dataclass
from datetime import datetime, timezone

# Score thresholds shared by the contract and its clients.
UPHELD_THRESHOLD = 70
DISPUTED_THRESHOLD = 40

# Validators agree when their independently produced scores land within this
# many points of the leader's score.
SCORE_TOLERANCE = 15

# Error prefixes let validators compare failure paths deterministically.
ERROR_EXPECTED = "[EXPECTED]"      # business logic - must match exactly
ERROR_EXTERNAL = "[EXTERNAL]"      # external 4xx - must match exactly
ERROR_TRANSIENT = "[TRANSIENT]"    # network/5xx - agree if both transient
ERROR_LLM = "[LLM_ERROR]"          # malformed LLM output - force rotation

# Basis-point denominator (10000 = 100%).
BPS_DENOMINATOR = 10000


def _verdict_from_score(score: int) -> str:
    """Derive a categorical verdict from the agreed numeric score."""
    if score >= UPHELD_THRESHOLD:
        return "upheld"
    if score >= DISPUTED_THRESHOLD:
        return "disputed"
    return "rejected"


def _clamp_score(value: int) -> int:
    if value < 0:
        return 0
    if value > 100:
        return 100
    return value


def _parse_json(text: str) -> dict:
    """Extract a JSON object from a possibly noisy LLM string."""
    import re

    first = text.find("{")
    last = text.rfind("}")
    if first == -1 or last == -1 or last < first:
        raise gl.vm.UserError(f"{ERROR_LLM} no JSON object in LLM response")
    snippet = text[first:last + 1]
    snippet = re.sub(r",(?!\s*[\{\[\"\w])", "", snippet)  # strip trailing commas
    try:
        parsed = json.loads(snippet)
    except Exception:
        raise gl.vm.UserError(f"{ERROR_LLM} invalid JSON in LLM response")
    if not isinstance(parsed, dict):
        raise gl.vm.UserError(f"{ERROR_LLM} LLM response is not a JSON object")
    return parsed


def _parse_score(analysis: dict) -> int:
    """Pull a 0-100 integer score out of an LLM response without using floats."""
    if not isinstance(analysis, dict):
        raise gl.vm.UserError(f"{ERROR_LLM} non-dict LLM response: {type(analysis)}")

    raw = analysis.get("score")
    if raw is None:
        for alt in ("rating", "points", "value", "match_score", "outcome_match_score"):
            if alt in analysis:
                raw = analysis[alt]
                break
    if raw is None:
        raise gl.vm.UserError(
            f"{ERROR_LLM} missing 'score'; keys: {list(analysis.keys())}"
        )

    s = str(raw).strip()
    if s.endswith("%"):
        s = s[:-1].strip()
    if "." in s:
        s = s.split(".")[0]
    digits = "".join(ch for ch in s if ch.isdigit())
    if not digits:
        raise gl.vm.UserError(f"{ERROR_LLM} non-numeric score: {raw}")
    return _clamp_score(int(digits))


def _build_prompt(task: str, claimed_outcome: str, evidence: str) -> str:
    return (
        "You are an impartial auditor scoring whether an autonomous AI agent "
        "delivered what it claimed. Judge only from the evidence provided; do "
        "not assume facts that are not present.\n\n"
        f"TASK THE AGENT ACCEPTED:\n{task}\n\n"
        f"OUTCOME THE AGENT CLAIMS:\n{claimed_outcome}\n\n"
        f"EVIDENCE (the agent's work log and artifacts):\n{evidence}\n\n"
        "Score from 0 to 100 how well the evidence supports the claimed outcome "
        "and fulfils the task:\n"
        "- 70-100: outcome clearly delivered and supported by the evidence.\n"
        "- 40-69: partially delivered, incomplete, or only weakly supported.\n"
        "- 0-39: not delivered, contradicted by the evidence, or misrepresented.\n\n"
        "Respond ONLY with strict JSON of the form "
        '{"score": <integer 0-100>, "reasoning": "<one or two sentences>"}'
    )


def _handle_leader_error(leaders_res: gl.vm.Result, leader_fn) -> bool:
    """Decide whether a validator agrees with a leader that raised an error."""
    leader_msg = getattr(leaders_res, "message", "") or ""
    try:
        leader_fn()
        return False  # leader failed but validator succeeded -> disagree
    except gl.vm.UserError as e:
        validator_msg = getattr(e, "message", "") or str(e)
        if validator_msg.startswith(ERROR_EXPECTED) or validator_msg.startswith(ERROR_EXTERNAL):
            return validator_msg == leader_msg
        if validator_msg.startswith(ERROR_TRANSIENT) and leader_msg.startswith(ERROR_TRANSIENT):
            return True
        return False
    except Exception:
        return False


@allow_storage
@dataclass
class Agent:
    agent_id: str
    owner: Address
    name: str
    framework: str
    description: str
    manifest_url: str
    registered_at: str
    total_evaluations: u256
    upheld: u256
    disputed: u256
    rejected: u256
    score_sum: u256
    endorsements: u256
    bond: u256


@allow_storage
@dataclass
class Evaluation:
    eval_id: str
    agent_id: str
    requester: Address
    task: str
    claimed_outcome: str
    evidence: str
    evidence_url: str
    score: u256
    verdict: str
    reasoning: str
    created_at: str


class TrustScore(gl.Contract):
    owner: Address
    fee_recipient: Address
    fee_bps: u256
    fees_accrued: u256
    total_evaluations: u256
    agents: TreeMap[str, Agent]
    agent_ids: DynArray[str]
    evaluations: TreeMap[str, Evaluation]
    eval_ids: DynArray[str]

    def __init__(self, fee_recipient: str, fee_bps: int):
        self.owner = gl.message.sender_address
        if fee_recipient:
            self.fee_recipient = Address(fee_recipient)
        else:
            self.fee_recipient = gl.message.sender_address
        bps = fee_bps
        if bps < 0:
            bps = 0
        if bps > BPS_DENOMINATOR:
            bps = BPS_DENOMINATOR
        self.fee_bps = u256(bps)
        self.fees_accrued = u256(0)
        self.total_evaluations = u256(0)

    # ----------------------------- writes ------------------------------------

    @gl.public.write
    def register_agent(
        self,
        agent_id: str,
        name: str,
        framework: str,
        description: str,
        manifest_url: str,
    ) -> None:
        aid = agent_id.strip()
        if not aid:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} agent_id is required")
        if aid in self.agents:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} agent already registered: {aid}")

        self.agents[aid] = Agent(
            agent_id=aid,
            owner=gl.message.sender_address,
            name=name,
            framework=framework,
            description=description,
            manifest_url=manifest_url,
            registered_at=datetime.now(timezone.utc).isoformat(),
            total_evaluations=u256(0),
            upheld=u256(0),
            disputed=u256(0),
            rejected=u256(0),
            score_sum=u256(0),
            endorsements=u256(0),
            bond=u256(0),
        )
        self.agent_ids.append(aid)

    @gl.public.write
    def request_evaluation(
        self,
        agent_id: str,
        task: str,
        claimed_outcome: str,
        evidence: str,
        evidence_url: str,
    ) -> str:
        aid = agent_id.strip()
        if aid not in self.agents:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} agent not registered: {aid}")
        if not task.strip() or not claimed_outcome.strip() or not evidence.strip():
            raise gl.vm.UserError(
                f"{ERROR_EXPECTED} task, claimed_outcome and evidence are required"
            )

        # Non-deterministic adjudication reaches consensus before any state change.
        result = self._adjudicate(task, claimed_outcome, evidence)
        score = _clamp_score(int(result["score"]))
        reasoning = str(result.get("reasoning", ""))[:800]
        verdict = _verdict_from_score(score)

        agent = self.agents[aid]
        n = int(agent.total_evaluations) + 1
        eval_id = f"{aid}#{n}"

        self.evaluations[eval_id] = Evaluation(
            eval_id=eval_id,
            agent_id=aid,
            requester=gl.message.sender_address,
            task=task,
            claimed_outcome=claimed_outcome,
            evidence=evidence,
            evidence_url=evidence_url,
            score=u256(score),
            verdict=verdict,
            reasoning=reasoning,
            created_at=datetime.now(timezone.utc).isoformat(),
        )
        self.eval_ids.append(eval_id)

        agent.total_evaluations = u256(n)
        agent.score_sum = u256(int(agent.score_sum) + score)
        if verdict == "upheld":
            agent.upheld = u256(int(agent.upheld) + 1)
        elif verdict == "disputed":
            agent.disputed = u256(int(agent.disputed) + 1)
        else:
            agent.rejected = u256(int(agent.rejected) + 1)

        self.total_evaluations = u256(int(self.total_evaluations) + 1)
        return eval_id

    @gl.public.write.payable
    def endorse_agent(self, agent_id: str) -> None:
        aid = agent_id.strip()
        if aid not in self.agents:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} agent not registered: {aid}")
        value = int(gl.message.value)
        if value <= 0:
            raise gl.vm.UserError(
                f"{ERROR_EXPECTED} endorsement requires a positive GEN value"
            )

        fee = (value * int(self.fee_bps)) // BPS_DENOMINATOR
        net = value - fee

        agent = self.agents[aid]
        agent.endorsements = u256(int(agent.endorsements) + 1)
        agent.bond = u256(int(agent.bond) + net)
        self.fees_accrued = u256(int(self.fees_accrued) + fee)

    # -------------------------- non-deterministic ----------------------------

    def _adjudicate(self, task: str, claimed_outcome: str, evidence: str) -> dict:
        prompt = _build_prompt(task, claimed_outcome, evidence)

        def leader_fn() -> dict:
            raw = gl.nondet.exec_prompt(prompt, response_format="json")
            analysis = raw if isinstance(raw, dict) else _parse_json(str(raw))
            score = _parse_score(analysis)
            reasoning = analysis.get("reasoning")
            if reasoning is None:
                reasoning = analysis.get("explanation", "")
            return {"score": score, "reasoning": str(reasoning)}

        def validator_fn(leaders_res: gl.vm.Result) -> bool:
            if not isinstance(leaders_res, gl.vm.Return):
                return _handle_leader_error(leaders_res, leader_fn)
            mine = leader_fn()
            their_score = _clamp_score(int(leaders_res.calldata["score"]))
            my_score = _clamp_score(int(mine["score"]))
            return abs(their_score - my_score) <= SCORE_TOLERANCE

        return gl.vm.run_nondet_unsafe(leader_fn, validator_fn)

    # ------------------------------- views -----------------------------------

    def _agent_view(self, a: Agent) -> dict:
        total = int(a.total_evaluations)
        trust_score = (int(a.score_sum) // total) if total > 0 else 0
        return {
            "agent_id": a.agent_id,
            "owner": str(a.owner),
            "name": a.name,
            "framework": a.framework,
            "description": a.description,
            "manifest_url": a.manifest_url,
            "registered_at": a.registered_at,
            "total_evaluations": total,
            "upheld": int(a.upheld),
            "disputed": int(a.disputed),
            "rejected": int(a.rejected),
            "trust_score": trust_score,
            "endorsements": int(a.endorsements),
            "bond_wei": str(int(a.bond)),
        }

    def _eval_view(self, e: Evaluation) -> dict:
        return {
            "eval_id": e.eval_id,
            "agent_id": e.agent_id,
            "requester": str(e.requester),
            "task": e.task,
            "claimed_outcome": e.claimed_outcome,
            "evidence": e.evidence,
            "evidence_url": e.evidence_url,
            "score": int(e.score),
            "verdict": e.verdict,
            "reasoning": e.reasoning,
            "created_at": e.created_at,
        }

    @gl.public.view
    def get_agent(self, agent_id: str) -> dict:
        aid = agent_id.strip()
        if aid not in self.agents:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} agent not found: {aid}")
        return self._agent_view(self.agents[aid])

    @gl.public.view
    def list_agents(self) -> list:
        out = []
        for aid in self.agent_ids:
            out.append(self._agent_view(self.agents[aid]))
        return out

    @gl.public.view
    def get_evaluation(self, eval_id: str) -> dict:
        if eval_id not in self.evaluations:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} evaluation not found: {eval_id}")
        return self._eval_view(self.evaluations[eval_id])

    @gl.public.view
    def list_evaluations_for_agent(self, agent_id: str) -> list:
        aid = agent_id.strip()
        out = []
        for eid in self.eval_ids:
            e = self.evaluations[eid]
            if e.agent_id == aid:
                out.append(self._eval_view(e))
        return out

    @gl.public.view
    def get_recent_evaluations(self, limit: int) -> list:
        n = len(self.eval_ids)
        lim = limit if limit > 0 else 10
        start = n - lim if n > lim else 0
        out = []
        i = n - 1
        while i >= start:
            out.append(self._eval_view(self.evaluations[self.eval_ids[i]]))
            i -= 1
        return out

    @gl.public.view
    def get_stats(self) -> dict:
        return {
            "total_agents": len(self.agent_ids),
            "total_evaluations": int(self.total_evaluations),
            "fees_accrued_wei": str(int(self.fees_accrued)),
        }

    @gl.public.view
    def get_config(self) -> dict:
        return {
            "owner": str(self.owner),
            "fee_recipient": str(self.fee_recipient),
            "fee_bps": int(self.fee_bps),
            "score_tolerance": SCORE_TOLERANCE,
            "upheld_threshold": UPHELD_THRESHOLD,
            "disputed_threshold": DISPUTED_THRESHOLD,
        }
