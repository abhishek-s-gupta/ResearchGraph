from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

_BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(_BACKEND_DIR / ".env")


@dataclass
class LLMResult:
    summary: str
    provider: str
    simulated: bool
    reason: str | None = None


def _extract_url_snippet(raw_input: str) -> str:
    text = raw_input.strip()
    if not (text.startswith("http://") or text.startswith("https://")):
        return text
    try:
        req = urllib.request.Request(
            text,
            headers={"User-Agent": "ResearchGraph-Reader/0.1"},
        )
        with urllib.request.urlopen(req, timeout=4) as resp:
            html = resp.read(32768).decode("utf-8", errors="ignore")
        cleaned = re.sub(r"<script[\s\S]*?</script>", " ", html, flags=re.IGNORECASE)
        cleaned = re.sub(r"<style[\s\S]*?</style>", " ", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"<[^>]+>", " ", cleaned)
        cleaned = re.sub(r"\s+", " ", cleaned).strip()
        if cleaned:
            return f"URL: {text}\nExtracted excerpt: {cleaned[:1500]}"
    except Exception:
        pass
    return f"URL: {text}"


def _build_prompt(node_type: str, title: str, material: str) -> str:
    kind = "research paper" if node_type == "paper" else "research question"
    return (
        f"You are the Reader agent in ResearchGraph. Summarize this {kind} concisely "
        f"in 2-3 clear sentences focusing on the core idea, method, or testable hypothesis.\n\n"
        f"Title: {title}\n"
        f"Source / Context:\n{material[:3000]}"
    )


def _call_gemini(prompt: str, api_key: str) -> str:
    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}"
        f":generateContent?key={api_key}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 220},
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    candidates = data.get("candidates") or []
    parts = candidates[0]["content"]["parts"]
    return " ".join(p.get("text", "") for p in parts).strip()


def _call_groq(prompt: str, api_key: str) -> str:
    model = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip() or "llama-3.3-70b-versatile"
    url = "https://api.groq.com/openai/v1/chat/completions"
    payload = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": "You are a concise research assistant summarizing papers and questions.",
            },
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.3,
        "max_tokens": 220,
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return data["choices"][0]["message"]["content"].strip()


def _simulated_summary(node_type: str, title: str, raw_input: str, fallback_why: str) -> LLMResult:
    snippet = re.sub(r"\s+", " ", raw_input).strip()
    if len(snippet) > 140:
        snippet = snippet[:137] + "..."
    if node_type == "paper":
        text = (
            f"[Simulated] Summary of '{title}': examines {snippet or 'the referenced architecture/method'} "
            f"and highlights key empirical trade-offs for small-scale reproduction."
        )
    else:
        text = (
            f"[Simulated] Research question '{title}': investigates {snippet or 'feasibility and baseline metrics'} "
            f"to guide the next controlled experiment."
        )
    return LLMResult(
        summary=text,
        provider="simulated",
        simulated=True,
        reason=fallback_why,
    )


def summarize_with_llm(node_type: str, title: str, source_input: str) -> LLMResult:
    """Summarize a paper or question via configured LLM provider, with safe simulated fallback."""
    load_dotenv(_BACKEND_DIR / ".env", override=True)
    provider = os.getenv("LLM_PROVIDER", "gemini").strip().lower()
    material = _extract_url_snippet(source_input)
    prompt = _build_prompt(node_type, title, material)

    if provider == "gemini":
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        if not api_key:
            return _simulated_summary(
                node_type, title, source_input, "GEMINI_API_KEY not set (simulated)"
            )
        try:
            text = _call_gemini(prompt, api_key)
            if text:
                return LLMResult(summary=text, provider="gemini", simulated=False)
            return _simulated_summary(
                node_type, title, source_input, "Empty Gemini response (simulated)"
            )
        except (urllib.error.URLError, TimeoutError, KeyError, IndexError, ValueError) as exc:
            return _simulated_summary(
                node_type, title, source_input, f"Gemini call failed: {exc}"
            )

    if provider == "groq":
        api_key = os.getenv("GROQ_API_KEY", "").strip()
        if not api_key:
            return _simulated_summary(
                node_type, title, source_input, "GROQ_API_KEY not set (simulated)"
            )
        try:
            text = _call_groq(prompt, api_key)
            if text:
                return LLMResult(summary=text, provider="groq", simulated=False)
            return _simulated_summary(
                node_type, title, source_input, "Empty Groq response (simulated)"
            )
        except (urllib.error.URLError, TimeoutError, KeyError, IndexError, ValueError) as exc:
            return _simulated_summary(
                node_type, title, source_input, f"Groq call failed: {exc}"
            )

    return _simulated_summary(
        node_type, title, source_input, f"Unsupported LLM_PROVIDER '{provider}' (simulated)"
    )
