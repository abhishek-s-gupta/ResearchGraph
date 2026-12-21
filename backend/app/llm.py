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


@dataclass
class WhatIfParseResult:
    parameters: dict
    branch_name: str
    needs_risky_package: str | None
    provider: str
    simulated: bool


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


def _call_active_llm(prompt: str) -> tuple[str | None, str]:
    load_dotenv(_BACKEND_DIR / ".env", override=True)
    provider = os.getenv("LLM_PROVIDER", "gemini").strip().lower()
    if provider == "gemini":
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        if not api_key:
            return None, "simulated"
        try:
            text = _call_gemini(prompt, api_key)
            return (text or None), ("gemini" if text else "simulated")
        except Exception:
            return None, "simulated"
    if provider == "groq":
        api_key = os.getenv("GROQ_API_KEY", "").strip()
        if not api_key:
            return None, "simulated"
        try:
            text = _call_groq(prompt, api_key)
            return (text or None), ("groq" if text else "simulated")
        except Exception:
            return None, "simulated"
    return None, "simulated"


def _rule_based_what_if_parse(prompt: str, base_params: dict) -> WhatIfParseResult:
    text = prompt.lower().strip()
    layers = int(base_params.get("layers", 4))
    epochs = int(base_params.get("epochs", 5))
    samples = int(base_params.get("samples", 5000))
    lr = float(base_params.get("lr", 0.005))
    batch_size = int(base_params.get("batch_size", 500))
    lr_schedule = str(base_params.get("lr_schedule", "fixed"))

    layer_match = re.search(r"(\d+)\s*layers?", text)
    if layer_match:
        layers = max(2, min(12, int(layer_match.group(1))))

    epoch_match = re.search(r"(\d+)\s*epochs?", text)
    if epoch_match:
        epochs = max(1, min(20, int(epoch_match.group(1))))

    batch_match = re.search(r"batch\s*(?:size)?\s*[=:]?\s*(\d+)", text)
    if batch_match:
        batch_size = max(16, min(2000, int(batch_match.group(1))))

    if re.search(r"(learning\s*rate|lr)\s*(x|\*|times)\s*2", text) or "double lr" in text:
        lr = round(lr * 2.0, 5)
    elif re.search(r"(learning\s*rate|lr)\s*(/|÷)\s*2", text) or "half lr" in text:
        lr = round(lr * 0.5, 5)
    else:
        lr_val_match = re.search(r"(?:learning\s*rate|lr)\s*[=:]?\s*(0\.\d+)", text)
        if lr_val_match:
            lr = float(lr_val_match.group(1))

    if "cosine" in text:
        lr_schedule = "cosine"
    elif "fixed" in text:
        lr_schedule = "fixed"

    risky_pkg = None
    pkg_match = re.search(r"(?:install|add|use\s+package)\s+([a-zA-Z0-9_\-]+(?:==[0-9.]+)?)", text)
    if pkg_match and pkg_match.group(1) not in ("cosine", "fixed"):
        risky_pkg = f"pip install {pkg_match.group(1)}"

    branch_name = f"{layers}L-bs{batch_size}-{lr_schedule[:3]}"
    return WhatIfParseResult(
        parameters={
            "layers": layers,
            "epochs": epochs,
            "samples": samples,
            "lr": lr,
            "batch_size": batch_size,
            "lr_schedule": lr_schedule,
        },
        branch_name=branch_name,
        needs_risky_package=risky_pkg,
        provider="rule-based",
        simulated=True,
    )


def parse_what_if_with_llm(prompt: str, base_params: dict) -> WhatIfParseResult:
    """Parse natural-language what-if prompt into experiment parameter overrides."""
    llm_prompt = (
        "Convert this experiment what-if instruction into JSON parameter overrides. "
        "Return ONLY valid JSON with keys: layers (int 2-12), epochs (int 1-20), "
        "samples (int 500-20000), lr (float), batch_size (int 16-2000), "
        "lr_schedule ('fixed' or 'cosine'), branch_name (short slug), "
        "needs_risky_package (string pip command or null).\n\n"
        f"Baseline parameters: {json.dumps(base_params)}\n"
        f"User what-if prompt: {prompt}"
    )
    raw, provider = _call_active_llm(llm_prompt)
    if raw:
        match = re.search(r"\{[\s\S]*\}", raw)
        if match:
            try:
                parsed = json.loads(match.group(0))
                layers = max(2, min(12, int(parsed.get("layers", base_params.get("layers", 4)))))
                epochs = max(1, min(20, int(parsed.get("epochs", base_params.get("epochs", 5)))))
                samples = max(500, min(20000, int(parsed.get("samples", base_params.get("samples", 5000)))))
                lr = float(parsed.get("lr", base_params.get("lr", 0.005)))
                batch_size = max(16, min(2000, int(parsed.get("batch_size", base_params.get("batch_size", 500)))))
                sched = str(parsed.get("lr_schedule", base_params.get("lr_schedule", "fixed"))).lower()
                lr_schedule = "cosine" if sched == "cosine" else "fixed"
                branch_name = str(parsed.get("branch_name") or f"{layers}L-bs{batch_size}-{lr_schedule[:3]}")[:40]
                risky = parsed.get("needs_risky_package")
                return WhatIfParseResult(
                    parameters={
                        "layers": layers,
                        "epochs": epochs,
                        "samples": samples,
                        "lr": lr,
                        "batch_size": batch_size,
                        "lr_schedule": lr_schedule,
                    },
                    branch_name=branch_name,
                    needs_risky_package=str(risky) if risky else None,
                    provider=provider,
                    simulated=False,
                )
            except (ValueError, TypeError, json.JSONDecodeError):
                pass
    return _rule_based_what_if_parse(prompt, base_params)


def explain_what_if_with_llm(
    baseline_params: dict,
    baseline_metrics: dict,
    whatif_params: dict,
    whatif_metrics: dict,
    prompt: str,
) -> LLMResult:
    """Generate a concise 'Why it differs' comparison between baseline and what-if runs."""
    llm_prompt = (
        "You are an ML research analyst. In 2-3 crisp sentences, explain why the what-if run "
        "differs from the baseline run using these exact parameters and metrics.\n\n"
        f"What-if prompt: {prompt}\n"
        f"Baseline params: {json.dumps(baseline_params)}, metrics: {json.dumps(baseline_metrics)}\n"
        f"What-if params: {json.dumps(whatif_params)}, metrics: {json.dumps(whatif_metrics)}"
    )
    raw, provider = _call_active_llm(llm_prompt)
    if raw:
        return LLMResult(summary=raw, provider=provider, simulated=False)

    base_bleu = float(baseline_metrics.get("bleu", 21.3))
    new_bleu = float(whatif_metrics.get("bleu", base_bleu))
    delta = round(new_bleu - base_bleu, 1)
    sign = "+" if delta >= 0 else ""
    base_loss = baseline_metrics.get("loss", "n/a")
    new_loss = whatif_metrics.get("loss", "n/a")
    return LLMResult(
        summary=(
            f"[Simulated] Adjusting parameters for '{prompt}' ({whatif_params.get('layers', 4)} layers, "
            f"lr={whatif_params.get('lr', 0.005)}, batch_size={whatif_params.get('batch_size', 500)}, "
            f"{whatif_params.get('lr_schedule', 'fixed')}) shifted BLEU by {sign}{delta} "
            f"({base_bleu} -> {new_bleu}) with final loss {base_loss} -> {new_loss}."
        ),
        provider="simulated",
        simulated=True,
    )
