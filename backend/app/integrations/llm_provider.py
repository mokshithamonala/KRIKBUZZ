"""Optional external LLM provider adapter for Ask the Match AI.

Never fabricates match scores. Injects verified database match facts into
system instructions, enforces timeouts, and reports honest unavailability when
no LLM API key is configured.
"""

from __future__ import annotations

import hashlib
import time
from typing import Any

import httpx

from app.core.config import get_settings

# Bounded short-TTL cache keyed by (question, verified_facts_hash, level, language)
# Ensures changing match state (score/seq) ALWAYS invalidates the cache immediately.
_LLM_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_LLM_CACHE_TTL_SEC = 15.0
_LLM_CACHE_MAX = 256


def _cache_key(question: str, verified_facts: list[str], level: str, language: str) -> str:
    raw = f"{question.strip().lower()}|{level}|{language}|{'||'.join(verified_facts)}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


async def generate_grounded_answer(
    *,
    question: str,
    level: str,
    language: str,
    verified_facts: list[str],
) -> dict[str, Any]:
    """Call configured server-side LLM provider with verified facts, or return deterministic grounded fallback."""
    settings = get_settings()
    start = time.perf_counter()
    api_key = settings.effective_llm_api_key
    provider = settings.effective_llm_provider

    if not settings.llm_configured:
        summary = (
            " ".join(verified_facts[:4])
            if verified_facts
            else "No live match record was supplied for this question."
        )
        return {
            "answer": (
                f"{summary} "
                f"(Deterministic grounded summary — configure LLM_API_KEY or GEMINI_API_KEY on the backend for conversational {language.upper()} explanations.)"
            ),
            "tactical_interpretation": (
                f"Explanation depth requested: {level}. Based strictly on verified match records; no predictions or stats were fabricated."
            ),
            "provider": "deterministic-fallback",
            "model": "grounded-sql-summary",
            "grounded": True,
            "latency_ms": int((time.perf_counter() - start) * 1000),
            "tokens_used": 0,
        }

    ck = _cache_key(question, verified_facts, level, language)
    now = time.monotonic()
    cached = _LLM_CACHE.get(ck)
    if cached and (now - cached[0]) < _LLM_CACHE_TTL_SEC:
        return {**cached[1], "cached": True, "latency_ms": 1}

    system_prompt = (
        "You are KRIKBUZZ LIVE's grounded cricket assistant. "
        "ONLY cite statistics, scores, player names, and events listed under VERIFIED_FACTS. "
        "Never invent cricket scores, player names, match results, or future deliveries in historical replays. "
        "Clearly distinguish simulated demo matches, historical replays, and near-live matches if noted in VERIFIED_FACTS. "
        "If the user asks for something not present in VERIFIED_FACTS, clearly say you do not have that verified data. "
        f"Explanation depth: {level}. Response language code: {language}. Keep responses concise and natural for speech."
    )
    facts_block = "\n".join(f"- {f}" for f in verified_facts) or "- No match facts available."
    user_prompt = f"VERIFIED_FACTS:\n{facts_block}\n\nQUESTION: {question}"

    model = settings.llm_model or ("gemini-2.5-flash" if provider == "gemini" else "gpt-4o-mini")

    try:
        async with httpx.AsyncClient(timeout=settings.llm_timeout_seconds) as client:
            raw_base = (settings.llm_base_url or "").strip().rstrip("/")
            if raw_base and not (raw_base.startswith("https://") or raw_base.startswith("http://")):
                raw_base = f"https://{raw_base.lstrip('/')}"
            base_clean = raw_base
            use_openai_compat = provider in ("openai", "compatible") or (
                provider == "gemini" and base_clean.endswith("/openai")
            )
            if use_openai_compat:
                base = base_clean if base_clean else "https://api.openai.com/v1"
                resp = await client.post(
                    f"{base}/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}"},
                    json={
                        "model": model,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                        "temperature": 0.2,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                answer_text = data["choices"][0]["message"]["content"]
                tokens = int(data.get("usage", {}).get("total_tokens", 0))
            elif provider == "gemini":
                gem_model = settings.llm_model or "gemini-2.5-flash"
                gem_base = (
                    base_clean
                    if base_clean
                    else "https://generativelanguage.googleapis.com/v1beta"
                )
                resp = await client.post(
                    f"{gem_base}/models/{gem_model}:generateContent",
                    headers={"x-goog-api-key": api_key},
                    json={
                        "system_instruction": {"parts": [{"text": system_prompt}]},
                        "contents": [{"parts": [{"text": user_prompt}]}],
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                answer_text = data["candidates"][0]["content"]["parts"][0]["text"]
                tokens = int(data.get("usageMetadata", {}).get("totalTokenCount", 0))
            else:
                raise ValueError(f"Unsupported LLM_PROVIDER: {provider}")
    except Exception as exc:
        return {
            "answer": f"AI provider unavailable ({type(exc).__name__}). Verified facts: {' '.join(verified_facts[:3])}",
            "tactical_interpretation": "Provider unavailable; fell back to verified match facts.",
            "provider": provider,
            "model": model,
            "grounded": True,
            "latency_ms": int((time.perf_counter() - start) * 1000),
            "tokens_used": 0,
        }

    result = {
        "answer": answer_text.strip(),
        "tactical_interpretation": f"Grounded response generated via {provider} ({model}) using verified match records.",
        "provider": provider,
        "model": model,
        "grounded": True,
        "latency_ms": int((time.perf_counter() - start) * 1000),
        "tokens_used": tokens,
    }
    if len(_LLM_CACHE) >= _LLM_CACHE_MAX:
        _LLM_CACHE.clear()
    _LLM_CACHE[ck] = (now, result)
    return result
