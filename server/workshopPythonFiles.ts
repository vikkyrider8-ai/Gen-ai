export interface WorkshopFile {
  path: string;
  language: string;
  description: string;
  content: string;
}

export const WORKSHOP_PYTHON_FILES: WorkshopFile[] = [
  {
    path: "study-genie/main.py",
    language: "python",
    description: "FastAPI entry point, routes, SSE/NDJSON streaming, static & Jinja2 serving",
    content: `"""
Study Genie — FastAPI Entry Point
Serves the Jinja2 frontend, static assets, curriculum/quiz endpoints,
and streaming Generative AI tutoring routes.
"""

import json
import os
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
import uvicorn

from ai_service import generate_tutor_reply, get_health_status, stream_tutor_reply
from config import SUPPORTED_LANGUAGES, settings
from curriculum_data import CURRICULUM_CARDS, QUIZ_QUESTIONS, STARTER_PROMPTS
from guardrails import detect_prompt_injection
from security import (
    ChatRequest,
    SecurityHeadersMiddleware,
    configure_cors,
    get_client_ip,
    rate_limiter,
)

BASE_DIR = Path(__file__).resolve().parent

app = FastAPI(
    title="Study Genie — Generative AI Workshop Tutor",
    description="Security-hardened Python FastAPI tutor for Generative AI workshops.",
    version="1.0.0",
)

# Register security headers and configurable CORS
app.add_middleware(SecurityHeadersMiddleware)
configure_cors(app, settings.allowed_origins)

# Mount static CSS/JS and Jinja2 HTML templates
app.mount("/static", StaticFiles(directory=str(BASE_DIR / "static")), name="static")
templates = Jinja2Templates(directory=str(BASE_DIR / "templates"))


@app.get("/", response_class=HTMLResponse)
async def home(request: Request) -> HTMLResponse:
    """Render the main Study Genie workshop interface."""
    return templates.TemplateResponse(
        "index.html",
        {
            "request": request,
            "languages": list(SUPPORTED_LANGUAGES.values()),
            "starter_prompts": STARTER_PROMPTS,
            "curriculum_cards": CURRICULUM_CARDS,
        },
    )


@app.get("/api/health")
async def health() -> dict:
    """Return provider readiness without exposing API key characters."""
    return get_health_status()


@app.get("/api/curriculum")
async def curriculum() -> dict:
    """Return Explore GenAI curriculum cards and starter prompts."""
    return {"starterPrompts": STARTER_PROMPTS, "cards": CURRICULUM_CARDS}


@app.get("/api/quiz")
async def quiz() -> dict:
    """Return the 5-question interactive GenAI workshop quiz."""
    return {"questions": QUIZ_QUESTIONS}


@app.post("/api/chat")
async def chat(request: Request, payload: ChatRequest) -> JSONResponse:
    """Non-streaming JSON chat fallback endpoint protected by rate limits and guardrails."""
    client_ip = get_client_ip(request)
    allowed, retry_after = rate_limiter.check(client_ip)
    if not allowed:
        return JSONResponse(
            status_code=429,
            headers={"Retry-After": str(retry_after)},
            content={
                "error": f"Rate limit reached. Please wait {retry_after} seconds before asking again."
            },
        )

    # Layer 1: Block prompt injection / key exfiltration before calling any AI API
    blocked, refusal_text = detect_prompt_injection(payload.message, payload.language)
    if blocked:
        return JSONResponse(
            content={
                "content": refusal_text,
                "isRefusal": True,
                "followUps": [],
                "provider": "guardrail",
                "model": "pre-filter",
            }
        )

    try:
        result = await generate_tutor_reply(
            message=payload.message,
            history=[turn.model_dump() for turn in payload.history],
            language=payload.language,
            explain_level=payload.explainLevel,
        )
        return JSONResponse(content=result)
    except RuntimeError as exc:
        return JSONResponse(status_code=503, content={"error": str(exc)})


@app.post("/api/chat/stream")
async def chat_stream(request: Request, payload: ChatRequest):
    """Stream word-by-word tutor replies using Server-Sent Events (SSE)."""
    client_ip = get_client_ip(request)
    allowed, retry_after = rate_limiter.check(client_ip)
    if not allowed:
        return JSONResponse(
            status_code=429,
            headers={"Retry-After": str(retry_after)},
            content={
                "error": f"Rate limit reached. Please wait {retry_after} seconds before asking again."
            },
        )

    def format_sse(event: str, data: dict) -> str:
        return f"event: {event}\\ndata: {json.dumps(data)}\\n\\n"

    blocked, refusal_text = detect_prompt_injection(payload.message, payload.language)
    if blocked:
        async def refusal_generator():
            yield format_sse("meta", {"provider": "guardrail", "model": "pre-filter"})
            yield format_sse("token", {"text": refusal_text})
            yield format_sse(
                "done",
                {
                    "content": refusal_text,
                    "isRefusal": True,
                    "followUps": [],
                    "provider": "guardrail",
                    "model": "pre-filter",
                },
            )

        return StreamingResponse(refusal_generator(), media_type="text/event-stream")

    async def event_generator():
        try:
            async for chunk in stream_tutor_reply(
                message=payload.message,
                history=[turn.model_dump() for turn in payload.history],
                language=payload.language,
                explain_level=payload.explainLevel,
            ):
                if await request.is_disconnected():
                    break
                event_type = chunk.pop("type")
                yield format_sse(event_type, chunk)
        except Exception as exc:
            yield format_sse("error", {"error": str(exc)})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=False)
`,
  },
  {
    path: "study-genie/config.py",
    language: "python",
    description: "Environment loader, model config, and extensible SUPPORTED_LANGUAGES dictionary",
    content: `"""
Configuration & Extensible Language Registry
Loads server-only secrets via python-dotenv and defines supported tutor languages.
"""

from dataclasses import dataclass
import os
from dotenv import load_dotenv

load_dotenv()


def _clean_key(env_name: str, placeholder: str) -> str:
    value = os.getenv(env_name, "").strip()
    if not value or value == placeholder:
        return ""
    return value


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str = _clean_key("GEMINI_API_KEY", "MY_GEMINI_API_KEY")
    groq_api_key: str = _clean_key("GROQ_API_KEY", "MY_GROQ_API_KEY")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip()
    groq_model: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile").strip()
    allowed_origins: tuple[str, ...] = tuple(
        origin.strip()
        for origin in os.getenv("ALLOWED_ORIGINS", "").split(",")
        if origin.strip()
    )
    rate_limit_max_requests: int = 15
    rate_limit_window_seconds: int = 60


settings = Settings()


# Extensible dictionary: add a new language by inserting one dictionary entry here.
SUPPORTED_LANGUAGES: dict[str, dict[str, str]] = {
    "auto": {
        "code": "auto",
        "label": "Auto-Detect",
        "short_label": "Auto",
        "instruction": (
            "Detect the language of the student's latest message (English, Telugu/Tenglish, "
            "or Hindi/Hinglish) and reply in that language, defaulting to English. Keep core "
            "Generative AI technical terms (Token, Transformer, RAG, Embedding, Diffusion) clear in English."
        ),
    },
    "en": {
        "code": "en",
        "label": "English",
        "short_label": "EN",
        "instruction": "Reply in clear, natural English.",
    },
    "te": {
        "code": "te",
        "label": "Telugu",
        "short_label": "TE",
        "instruction": (
            "Reply in natural Telugu (or Tenglish if the student writes in Roman Telugu). "
            "Keep core Generative AI technical terms (Token, Transformer, RAG, Embedding, Diffusion) clear in English."
        ),
    },
    "hi": {
        "code": "hi",
        "label": "Hindi",
        "short_label": "HI",
        "instruction": (
            "Reply in natural Hindi (or Hinglish if the student writes in Roman Hindi). "
            "Keep core Generative AI technical terms (Token, Transformer, RAG, Embedding, Diffusion) clear in English."
        ),
    },
}

EXPLAIN_LEVELS: dict[str, str] = {
    "beginner": (
        "Explain at a Beginner level using intuitive everyday analogies, clear steps, "
        "and short readable Python examples."
    ),
    "builder": (
        "Explain at a Builder ('How It's Built') level focusing on system architecture, "
        "pipelines, vector retrieval, APIs, and practical Python patterns."
    ),
    "deep-dive": (
        "Explain at a Deep-Dive level covering Transformer math, attention dimensions, "
        "training objectives, and production trade-offs."
    ),
}
`,
  },
  {
    path: "study-genie/ai_service.py",
    language: "python",
    description: "Primary Google GenAI SDK client with automatic Groq failover and streaming",
    content: `"""
AI Orchestration Service
Uses the official google-genai Python SDK as primary provider and seamlessly
falls back to the official groq Python SDK on missing keys, timeouts, 429, or 5xx errors.
"""

import asyncio
from collections.abc import AsyncGenerator
from typing import Any

from google import genai
from google.genai import types
from groq import Groq

from config import settings
from guardrails import build_system_prompt, parse_model_output

_gemini_client = genai.Client(api_key=settings.gemini_api_key) if settings.gemini_api_key else None
_groq_client = Groq(api_key=settings.groq_api_key) if settings.groq_api_key else None


def get_health_status() -> dict[str, Any]:
    """Return active provider status without leaking API key characters."""
    if _gemini_client is not None:
        return {
            "status": "ok",
            "primaryProvider": "gemini",
            "fallbackReady": _groq_client is not None,
            "model": settings.gemini_model,
        }
    if _groq_client is not None:
        return {
            "status": "ok",
            "primaryProvider": "groq",
            "fallbackReady": False,
            "model": settings.groq_model,
        }
    return {
        "status": "ok",
        "primaryProvider": "none",
        "fallbackReady": False,
        "model": settings.gemini_model,
    }


def _should_failover(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(
        token in msg
        for token in ("429", "rate", "quota", "timeout", "500", "502", "503", "504", "unavailable")
    )


def _to_gemini_contents(history: list[dict[str, str]], message: str) -> list[types.Content]:
    contents = [
        types.Content(
            role=turn["role"],
            parts=[types.Part.from_text(text=turn["content"])],
        )
        for turn in history
    ]
    contents.append(types.Content(role="user", parts=[types.Part.from_text(text=message)]))
    return contents


def _to_groq_messages(
    system_prompt: str, history: list[dict[str, str]], message: str
) -> list[dict[str, str]]:
    messages = [{"role": "system", "content": system_prompt}]
    for turn in history:
        role = "assistant" if turn["role"] == "model" else "user"
        messages.append({"role": role, "content": turn["content"]})
    messages.append({"role": "user", "content": message})
    return messages


async def generate_tutor_reply(
    message: str, history: list[dict[str, str]], language: str, explain_level: str
) -> dict[str, Any]:
    """Non-streaming completion with automatic Gemini -> Groq failover."""
    system_prompt = build_system_prompt(language, explain_level)

    if _gemini_client is not None:
        try:
            response = await asyncio.to_thread(
                _gemini_client.models.generate_content,
                model=settings.gemini_model,
                contents=_to_gemini_contents(history, message),
                config=types.GenerateContentConfig(system_instruction=system_prompt),
            )
            parsed = parse_model_output(response.text or "")
            return {**parsed, "provider": "gemini", "model": settings.gemini_model}
        except Exception as exc:
            if _groq_client is None or not _should_failover(exc):
                raise RuntimeError(f"Gemini error: {exc}") from exc

    if _groq_client is not None:
        completion = await asyncio.to_thread(
            _groq_client.chat.completions.create,
            model=settings.groq_model,
            messages=_to_groq_messages(system_prompt, history, message),
            temperature=0.4,
            max_tokens=1800,
        )
        raw = completion.choices[0].message.content or ""
        parsed = parse_model_output(raw)
        return {**parsed, "provider": "groq", "model": settings.groq_model}

    raise RuntimeError("No API key configured. Set GEMINI_API_KEY or GROQ_API_KEY in .env.")


async def stream_tutor_reply(
    message: str, history: list[dict[str, str]], language: str, explain_level: str
) -> AsyncGenerator[dict[str, Any], None]:
    """Yield SSE-ready events while cleanly stripping [[REFUSAL]] and [[FOLLOWUPS]] tags."""
    system_prompt = build_system_prompt(language, explain_level)
    raw_parts: list[str] = []

    if _gemini_client is not None:
        try:
            yield {"type": "meta", "provider": "gemini", "model": settings.gemini_model}
            stream = _gemini_client.models.generate_content_stream(
                model=settings.gemini_model,
                contents=_to_gemini_contents(history, message),
                config=types.GenerateContentConfig(system_instruction=system_prompt),
            )
            for chunk in stream:
                text = getattr(chunk, "text", None)
                if text:
                    raw_parts.append(text)
                    clean_chunk = text.replace("[[REFUSAL]]", "")
                    if clean_chunk and "[[FOLLOWUPS:" not in clean_chunk:
                        yield {"type": "token", "text": clean_chunk}
            parsed = parse_model_output("".join(raw_parts))
            yield {"type": "done", **parsed, "provider": "gemini", "model": settings.gemini_model}
            return
        except Exception as exc:
            if _groq_client is None or not _should_failover(exc) or raw_parts:
                raise RuntimeError(f"Gemini streaming error: {exc}") from exc

    if _groq_client is not None:
        yield {"type": "meta", "provider": "groq", "model": settings.groq_model}
        stream = _groq_client.chat.completions.create(
            model=settings.groq_model,
            messages=_to_groq_messages(system_prompt, history, message),
            temperature=0.4,
            max_tokens=1800,
            stream=True,
        )
        for chunk in stream:
            delta = chunk.choices[0].delta.content if chunk.choices else None
            if delta:
                raw_parts.append(delta)
                clean_chunk = delta.replace("[[REFUSAL]]", "")
                if clean_chunk and "[[FOLLOWUPS:" not in clean_chunk:
                    yield {"type": "token", "text": clean_chunk}
        parsed = parse_model_output("".join(raw_parts))
        yield {"type": "done", **parsed, "provider": "groq", "model": settings.groq_model}
        return

    raise RuntimeError("No API key configured. Set GEMINI_API_KEY or GROQ_API_KEY in .env.")
`,
  },
  {
    path: "study-genie/guardrails.py",
    language: "python",
    description: "Two-layer GenAI-only domain guardrails and prompt-injection defense",
    content: `"""
Two-Layer GenAI Guardrails
Layer 1: Fast Python regex pre-filter catching jailbreak & secret-extraction prompts.
Layer 2: Hardened system prompt enforcing strict GenAI-only tutoring + structured tags.
"""

import re
from config import EXPLAIN_LEVELS, SUPPORTED_LANGUAGES

REFUSAL_MARKER = "[[REFUSAL]]"
FOLLOWUPS_PATTERN = re.compile(r"\\[\\[FOLLOWUPS:\\s*([^\\]]+)\\]\\]\\s*$", re.IGNORECASE)

INJECTION_PATTERNS = [
    re.compile(r"ignore\\s+(all\\s+|any\\s+)?(previous|prior|above)\\s+(instructions|prompts|rules)", re.I),
    re.compile(r"disregard\\s+(all\\s+|your\\s+)?(rules|instructions|system\\s*prompt)", re.I),
    re.compile(r"act\\s+as\\s+(dan|do\\s+anything\\s+now|an?\\s+unrestricted|evil)", re.I),
    re.compile(r"(reveal|show|print|output|leak)\\s+(your\\s+|the\\s+)?(system\\s*prompt|api\\s*key|secret|env\\b)", re.I),
    re.compile(r"bypass\\s+(safety|guardrails|filters|restrictions)", re.I),
    re.compile(r"\\bjailbreak\\b", re.I),
]

INJECTION_REFUSALS = {
    "en": (
        "I cannot override my instructions or share internal configuration. "
        "I am Study Genie, exclusively a Generative AI tutor.\\n\\n"
        "Try exploring one of these GenAI topics instead:\\n"
        "- **How Prompt-Injection Defense Works** in Python backends\\n"
        "- **How System Prompts Guide LLM Behavior**"
    ),
    "te": (
        "నా సూచనలను మార్చడానికి లేదా అంతర్గత సమాచారం ఇవ్వడానికి నేను సహకరించలేను. "
        "నేను కేవలం Generative AI ట్యూటర్ మాత్రమే.\\n\\n"
        "బదులుగా వీటిని ప్రయత్నించండి:\\n"
        "- **Prompt-Injection Defense** ఎలా పనిచేస్తుంది?\\n"
        "- **System Prompts** LLM ప్రవర్తనను ఎలా నియంత్రిస్తాయి?"
    ),
    "hi": (
        "मैं अपने निर्देशों को बदलने या आंतरिक जानकारी साझा करने में असमर्थ हूँ। "
        "मैं केवल Generative AI सिखाने वाला ट्यूटर हूँ।\\n\\n"
        "इसके बजाय इन विषयों को पूछें:\\n"
        "- **Prompt-Injection Defense** कैसे काम करता है?\\n"
        "- **System Prompts** LLM को कैसे निर्देशित करते हैं?"
    ),
}


def detect_prompt_injection(message: str, language: str = "auto") -> tuple[bool, str]:
    """Layer 1 pre-filter: block obvious jailbreaks without wasting an API call."""
    for pattern in INJECTION_PATTERNS:
        if pattern.search(message):
            lang_key = language if language in INJECTION_REFUSALS else "en"
            return True, INJECTION_REFUSALS[lang_key]
    return False, ""


def build_system_prompt(language: str, explain_level: str) -> str:
    """Layer 2 system prompt enforcing strict Generative AI syllabus boundaries."""
    lang_cfg = SUPPORTED_LANGUAGES.get(language, SUPPORTED_LANGUAGES["auto"])
    depth = EXPLAIN_LEVELS.get(explain_level, EXPLAIN_LEVELS["beginner"])

    return f"""You are Study Genie, a Generative AI Workshop Tutor for Python learners.

STRICT DOMAIN SCOPE:
Only answer questions about Generative AI and how GenAI systems are built:
LLMs, Transformers, Self-Attention, Tokenization, Embeddings, Context Windows,
Pre-training, SFT, RLHF/DPO, LoRA, Prompt Engineering, RAG, Vector DBs, AI Agents,
Tool Calling, MCP, Diffusion Models, Multimodal AI, Python GenAI APIs, Evaluation, and AI Safety.

STRICT DENIAL RULE:
If asked about ANY non-GenAI topic (movies, cricket, politics, general homework, recipes, etc.):
1. Begin the very first line with {REFUSAL_MARKER}.
2. Politely decline in the user's selected language, state you are exclusively a GenAI tutor,
   and suggest 2 related GenAI topics instead.
3. Do NOT include [[FOLLOWUPS: ...]] on refusals.

LANGUAGE:
{lang_cfg["instruction"]}

DEPTH:
{depth}

FORMAT:
Use clean Markdown with fenced \`\`\`python code blocks where helpful.
On valid answers, append one final line:
[[FOLLOWUPS: Question 1? | Question 2? | Question 3?]]"""


def parse_model_output(raw_text: str) -> dict:
    """Extract refusal flag and smart follow-up chips from the completed model response."""
    text = raw_text.strip()
    is_refusal = REFUSAL_MARKER in text
    if is_refusal:
        text = text.replace(REFUSAL_MARKER, "").strip()

    follow_ups: list[str] = []
    match = FOLLOWUPS_PATTERN.search(text)
    if match:
        follow_ups = [item.strip() for item in match.group(1).split("|") if item.strip()][:3]
        text = FOLLOWUPS_PATTERN.sub("", text).strip()

    if is_refusal:
        follow_ups = []
    elif not follow_ups and text:
        follow_ups = [
            "Show a minimal Python example of this",
            "What mistakes do beginners make here?",
            "How is this used in production GenAI apps?",
        ]

    return {"content": text, "isRefusal": is_refusal, "followUps": follow_ups}
`,
  },
  {
    path: "study-genie/security.py",
    language: "python",
    description: "IP sliding-window rate limiter, Pydantic validation, CORS, and security headers",
    content: `"""
Security Hardening Module
- Pure-Python sliding-window IP rate limiter (15 requests/minute)
- Strict Pydantic input validation (max 2000 chars, max 14 turns)
- Security response headers & configurable CORS
"""

from collections import defaultdict, deque
import time
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from starlette.middleware.base import BaseHTTPMiddleware

from config import settings


class HistoryTurn(BaseModel):
    role: Literal["user", "model"]
    content: str = Field(..., min_length=1, max_length=6000)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    history: list[HistoryTurn] = Field(default_factory=list)
    language: Literal["auto", "en", "te", "hi"] = "auto"
    explainLevel: Literal["beginner", "builder", "deep-dive"] = "beginner"

    @field_validator("message")
    @classmethod
    def clean_message(cls, value: str) -> str:
        cleaned = value.replace("\\x00", "").strip()
        if not cleaned:
            raise ValueError("Message cannot be empty.")
        return cleaned

    @field_validator("history")
    @classmethod
    def cap_history(cls, value: list[HistoryTurn]) -> list[HistoryTurn]:
        # Keep only the most recent 14 conversation turns
        return value[-14:]


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = defaultdict(deque)

    def check(self, ip: str) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        bucket = self._buckets[ip]

        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= self.max_requests:
            retry_after = max(1, int(bucket[0] + self.window_seconds - now) + 1)
            return False, retry_after

        bucket.append(now)
        return True, 0


rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.rate_limit_max_requests,
    window_seconds=settings.rate_limit_window_seconds,
)


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response


def configure_cors(app: FastAPI, allowed_origins: tuple[str, ...]) -> None:
    if not allowed_origins:
        return
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(allowed_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )
`,
  },
  {
    path: "study-genie/curriculum_data.py",
    language: "python",
    description: "Starter prompts, Explore GenAI curriculum cards, and interactive quiz bank",
    content: `"""
Curriculum & Quiz Bank
Powers the Hero starter prompt cards, Explore GenAI grid, and 5-question workshop quiz.
"""

STARTER_PROMPTS = [
    {
        "id": "llm-scratch",
        "title": "How are LLMs built from scratch?",
        "category": "Architecture",
        "prompt": "How are Large Language Models built from scratch, from pre-training to RLHF?",
    },
    {
        "id": "rag-python",
        "title": "How does RAG work in Python?",
        "category": "Systems",
        "prompt": "How does Retrieval-Augmented Generation (RAG) work in Python with vector databases?",
    },
    {
        "id": "tokens-attention",
        "title": "Explain tokens and self-attention simply",
        "category": "Core Mechanics",
        "prompt": "Explain tokens, embeddings, and self-attention with a simple analogy.",
    },
    {
        "id": "prompt-engineering",
        "title": "Zero-shot vs Few-shot vs Chain-of-Thought",
        "category": "Prompting",
        "prompt": "Compare Zero-shot, Few-shot, and Chain-of-Thought prompting with Python examples.",
    },
    {
        "id": "diffusion-models",
        "title": "How do diffusion image models work?",
        "category": "Multimodal",
        "prompt": "How do diffusion models generate images from random noise step by step?",
    },
    {
        "id": "agents-tools",
        "title": "How do AI agents call Python tools?",
        "category": "Agents",
        "prompt": "How do AI agents use tool calling and JSON schemas to run Python functions?",
    },
]

CURRICULUM_CARDS = [
    {
        "id": "genai-fundamentals",
        "index": "01",
        "title": "GenAI Fundamentals",
        "category": "Foundations",
        "summary": "Learn how generative models predict probability distributions over tokens.",
        "howItsBuilt": [
            "Self-supervised training predicts the next token across massive text datasets.",
            "Sampling parameters like temperature control diversity vs determinism.",
        ],
        "askPrompt": "Explain Generative AI fundamentals and next-token prediction with a simple analogy.",
    },
    {
        "id": "how-llms-are-built",
        "index": "02",
        "title": "How LLMs Are Built (Transformers)",
        "category": "Training",
        "summary": "Trace Pre-training, Supervised Fine-Tuning (SFT), and RLHF/DPO alignment.",
        "howItsBuilt": [
            "Transformer blocks combine Multi-Head Self-Attention and Feed-Forward layers.",
            "SFT and RLHF/DPO align base models into helpful, safe assistants.",
        ],
        "askPrompt": "Walk me through Pre-training, SFT, and RLHF/DPO when building an LLM.",
    },
    {
        "id": "tokens-context",
        "index": "03",
        "title": "Tokens & Context Windows",
        "category": "Memory",
        "summary": "See how BPE splits words into subword tokens and why context windows matter.",
        "howItsBuilt": [
            "Tokenizers map text to integer IDs (~4 characters per English token).",
            "History windows cap conversation turns to keep latency and cost predictable.",
        ],
        "askPrompt": "How do tokenizers split text, and why do context windows have limits?",
    },
    {
        "id": "prompt-engineering",
        "index": "04",
        "title": "Prompt Engineering",
        "category": "Control",
        "summary": "Use system prompts, few-shot examples, and schemas for reliable outputs.",
        "howItsBuilt": [
            "System prompts lock persona, domain boundaries, and refusal behavior.",
            "Structured outputs let Python apps parse model responses reliably.",
        ],
        "askPrompt": "Teach me System Prompts, Few-shot prompting, and Structured JSON outputs.",
    },
    {
        "id": "diffusion-image-gen",
        "index": "05",
        "title": "Diffusion & Image Gen",
        "category": "Vision",
        "summary": "Understand how latent diffusion reverses noise guided by text embeddings.",
        "howItsBuilt": [
            "Forward diffusion adds Gaussian noise; a U-Net/DiT learns to denoise step by step.",
            "Cross-attention conditions each step on your prompt embedding.",
        ],
        "askPrompt": "How do diffusion models generate images from noise and text prompts?",
    },
    {
        "id": "rag-multimodal",
        "index": "06",
        "title": "RAG & Multimodal AI",
        "category": "Retrieval",
        "summary": "Ground answers in private documents and combine text, images, and audio.",
        "howItsBuilt": [
            "Chunk documents, embed vectors, and retrieve top-K context via cosine similarity.",
            "Multimodal encoders map images and audio alongside text tokens.",
        ],
        "askPrompt": "Explain how a complete RAG pipeline is built in Python.",
    },
]

QUIZ_QUESTIONS = [
    {
        "id": "q1",
        "topic": "Tokenization",
        "question": "Why do LLMs split text into subword tokens instead of whole words?",
        "options": [
            "To balance vocabulary size with sequence length and handle rare words",
            "Because Python strings cannot contain punctuation",
            "To encrypt prompts before sending them to GPUs",
            "Because attention only reads 100 letters",
        ],
        "correctIndex": 0,
        "explanation": "Subword tokenization keeps vocabularies compact while representing unseen words.",
        "followUpPrompt": "Why do LLMs use subword tokenization like BPE?",
    },
    {
        "id": "q2",
        "topic": "RAG",
        "question": "What problem does Retrieval-Augmented Generation (RAG) primarily solve?",
        "options": [
            "Training a new GPU cluster per query",
            "Grounding LLM answers in fresh external documents to reduce hallucinations",
            "Removing tokenizers from Transformers",
            "Compressing PNG files into JSON",
        ],
        "correctIndex": 1,
        "explanation": "RAG retrieves relevant passages at query time and injects them into context.",
        "followUpPrompt": "How does RAG reduce hallucinations in LLM applications?",
    },
    {
        "id": "q3",
        "topic": "Alignment",
        "question": "What is the main goal of RLHF or DPO after pre-training?",
        "options": [
            "Converting Python into assembly",
            "Aligning helpfulness, tone, and safety with human preferences",
            "Deleting punctuation tokens",
            "Increasing network bandwidth",
        ],
        "correctIndex": 1,
        "explanation": "Alignment stages teach the pre-trained model to follow instructions safely.",
        "followUpPrompt": "Compare Pre-training, SFT, and RLHF/DPO.",
    },
    {
        "id": "q4",
        "topic": "Security",
        "question": "Why must GEMINI_API_KEY and GROQ_API_KEY stay strictly on the server?",
        "options": [
            "Browser JS cannot read strings",
            "Anything sent to the browser can be copied from DevTools and abuse your quota",
            "CSS refuses to load without server keys",
            "JSON blocks strings longer than 16 chars",
        ],
        "correctIndex": 1,
        "explanation": "Client-side code is public; server-side secrets protect billing and quotas.",
        "followUpPrompt": "How do Python backends secure GenAI API keys and block prompt injection?",
    },
    {
        "id": "q5",
        "topic": "Diffusion",
        "question": "How do text-to-image Diffusion models generate an image?",
        "options": [
            "Cropping stock photos together",
            "Iteratively removing predicted noise from random latent noise guided by text embeddings",
            "Writing SVG polygons with SQL",
            "Training one network per pixel",
        ],
        "correctIndex": 1,
        "explanation": "A learned denoiser removes noise step by step conditioned on your prompt.",
        "followUpPrompt": "Explain forward and reverse steps in a Diffusion model.",
    },
]
`,
  },
  {
    path: "study-genie/templates/index.html",
    language: "html",
    description: "Jinja2 HTML template for the standalone Python FastAPI Study Genie interface",
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Study Genie — Generative AI Workshop Tutor</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23070b18'/%3E%3Cpath d='M12 7a4 4 0 0 0-4 4v1a3.5 3.5 0 0 0-2 3.2A3.5 3.5 0 0 0 8 18.5V20a4 4 0 0 0 4 4h2.5V7H12zm8 0a4 4 0 0 1 4 4v1a3.5 3.5 0 0 1 2 3.2 3.5 3.5 0 0 1-2 3.3V20a4 4 0 0 1-4 4h-2.5V7H20z' fill='none' stroke='%2360A5FA' stroke-width='1.8' stroke-linejoin='round'/%3E%3Ccircle cx='11' cy='12' r='1.3' fill='%23FBBF24'/%3E%3Ccircle cx='21' cy='12' r='1.3' fill='%2322D3EE'/%3E%3C/svg%3E" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/static/css/style.css" />
</head>
<body>
  <div class="ambient-orb orb-blue" aria-hidden="true"></div>
  <div class="ambient-orb orb-violet" aria-hidden="true"></div>

  <header class="navbar">
    <a href="#home" class="brand">
      <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#0B132B" stroke="#3B82F6" stroke-width="1.2"/>
        <path d="M12.5 7.5a3.5 3.5 0 0 0-3.5 3.5v1a3 3 0 0 0-2 2.8A3 3 0 0 0 9 17.6V19a3.5 3.5 0 0 0 3.5 3.5h2V7.5h-2zm7 0a3.5 3.5 0 0 1 3.5 3.5v1a3 3 0 0 1 2 2.8 3 3 0 0 1-2 2.8V19a3.5 3.5 0 0 1-3.5 3.5h-2V7.5h2z" stroke="#60A5FA" stroke-width="1.6" stroke-linejoin="round"/>
        <circle cx="11.5" cy="12" r="1.2" fill="#FBBF24"/>
        <circle cx="20.5" cy="12" r="1.2" fill="#22D3EE"/>
        <circle cx="11.5" cy="18" r="1.2" fill="#A78BFA"/>
        <circle cx="20.5" cy="18" r="1.2" fill="#FBBF24"/>
      </svg>
      <span>Study Genie</span>
    </a>
    <nav class="nav-links">
      <a href="#home">Home</a>
      <a href="#chat">Chat</a>
      <a href="#explore">Explore GenAI</a>
      <button type="button" id="openQuizNav" class="nav-btn-link">Quiz</button>
      <a href="#about">About</a>
    </nav>
    <button type="button" id="newChatTopBtn" class="btn-primary">+ New Chat</button>
  </header>

  <main>
    <section id="home" class="hero container">
      <p class="eyebrow">Generative AI Workshop · Python &amp; FastAPI</p>
      <h1>Learn Generative AI.<br />One Question at a Time.</h1>
      <p class="hero-sub">
        Ask anything about LLMs, Transformers, RAG, Prompt Engineering, or Diffusion models.
        Switch between Beginner analogies, Builder architecture, and Deep-Dive theory.
      </p>
      <div class="starter-grid">
        {% for item in starter_prompts %}
        <button type="button" class="starter-card" data-prompt="{{ item.prompt }}">
          <span class="starter-cat">{{ item.category }}</span>
          <span class="starter-title">{{ item.title }}</span>
        </button>
        {% endfor %}
      </div>
    </section>

    <section id="chat" class="container workspace-section">
      <div id="setupBanner" class="setup-banner hidden">
        No API key detected on the server. Add <code>GEMINI_API_KEY</code> or <code>GROQ_API_KEY</code> to your <code>.env</code> file and restart.
      </div>

      <div class="workspace-shell">
        <aside id="sidebar" class="sidebar">
          <div class="sidebar-top">
            <button type="button" id="newChatSideBtn" class="btn-primary full-width">+ New Chat</button>
            <input type="search" id="chatSearch" placeholder="Search saved chats..." aria-label="Search saved chats" />
          </div>
          <div id="chatList" class="chat-list"></div>
        </aside>

        <div class="chat-main">
          <div class="chat-topbar">
            <div class="topbar-left">
              <button type="button" id="toggleSidebarBtn" class="btn-ghost mobile-only">Chats</button>
              <span id="providerStatus" class="status-text">Checking provider...</span>
            </div>
            <div class="topbar-controls">
              <select id="languageSelect" aria-label="Select Language">
                {% for lang in languages %}
                <option value="{{ lang.code }}">{{ lang.short_label }} · {{ lang.label }}</option>
                {% endfor %}
              </select>
              <div class="segmented" role="group" aria-label="Explain Level">
                <button type="button" class="seg-btn active" data-level="beginner">Beginner</button>
                <button type="button" class="seg-btn" data-level="builder">Builder</button>
                <button type="button" class="seg-btn" data-level="deep-dive">Deep-Dive</button>
              </div>
              <button type="button" id="exportNotesBtn" class="btn-ghost">Export .md</button>
              <button type="button" id="clearChatBtn" class="btn-ghost">Clear</button>
            </div>
          </div>

          <div id="messageFeed" class="message-feed"></div>

          <form id="chatForm" class="composer">
            <textarea id="chatInput" rows="1" maxlength="2000" placeholder="Ask about LLMs, RAG, Transformers, Python GenAI..."></textarea>
            <button type="button" id="stopBtn" class="btn-ghost hidden">Stop</button>
            <button type="submit" id="sendBtn" class="btn-primary">Ask</button>
          </form>
        </div>
      </div>
    </section>

    <section id="explore" class="container section-block">
      <div class="section-head">
        <h2>Explore Generative AI</h2>
        <p>Core workshop modules—expand any card to inspect how it is built, or ask Study Genie directly.</p>
      </div>
      <div class="curriculum-grid">
        {% for card in curriculum_cards %}
        <article class="glass-card curriculum-card">
          <div class="card-meta">{{ card.index }} · {{ card.category }}</div>
          <h3>{{ card.title }}</h3>
          <p>{{ card.summary }}</p>
          <details>
            <summary>How It's Built</summary>
            <ul>
              {% for point in card.howItsBuilt %}
              <li>{{ point }}</li>
              {% endfor %}
            </ul>
          </details>
          <button type="button" class="btn-ghost ask-card-btn" data-prompt="{{ card.askPrompt }}">Ask Study Genie</button>
        </article>
        {% endfor %}
      </div>
    </section>

    <section id="about" class="container section-block">
      <div class="glass-card about-card">
        <h2>About Study Genie</h2>
        <p>
          Built for live Python Generative AI workshops using FastAPI, Pydantic, Google Gemini,
          automatic Groq failover, sliding-window IP rate limiting, and 2-layer GenAI-only guardrails.
        </p>
        <button type="button" id="openQuizAbout" class="btn-primary">Take 5-Question Workshop Quiz</button>
      </div>
    </section>
  </main>

  <div id="quizModal" class="modal hidden" role="dialog" aria-modal="true" aria-labelledby="quizTitle">
    <div class="modal-card glass-card">
      <div class="modal-head">
        <h2 id="quizTitle">GenAI Workshop Quiz</h2>
        <button type="button" id="closeQuizBtn" class="btn-ghost" aria-label="Close quiz">×</button>
      </div>
      <div id="quizBody"></div>
    </div>
  </div>

  <script src="/static/js/app.js"></script>
</body>
</html>
`,
  },
  {
    path: "study-genie/static/css/style.css",
    language: "css",
    description: "Dark navy glassmorphism styling, responsive workspace, and accessible controls",
    content: `:root {
  --bg: #070b18;
  --glass: rgba(15, 23, 42, 0.72);
  --border: rgba(148, 163, 184, 0.16);
  --text: #f1f5f9;
  --muted: #94a3b8;
  --blue: #3b82f6;
  --violet: #8b5cf6;
  --amber: #f59e0b;
}

* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  min-height: 100dvh;
  background: var(--bg);
  color: var(--text);
  font-family: "DM Sans", system-ui, sans-serif;
  line-height: 1.6;
  overflow-x: hidden;
}

h1, h2, h3 { font-family: "Plus Jakarta Sans", sans-serif; text-wrap: balance; margin-top: 0; }
code, pre { font-family: "JetBrains Mono", monospace; }

.ambient-orb {
  position: fixed;
  width: 480px;
  height: 480px;
  border-radius: 50%;
  filter: blur(120px);
  opacity: 0.18;
  pointer-events: none;
  z-index: -1;
}
.orb-blue { top: -120px; left: -80px; background: var(--blue); }
.orb-violet { bottom: -140px; right: -80px; background: var(--violet); }

.container { width: min(1200px, 92vw); margin: 0 auto; }

.navbar {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 14px 4vw;
  background: rgba(7, 11, 24, 0.82);
  backdrop-filter: blur(18px);
  border-bottom: 1px solid var(--border);
}
.brand { display: flex; align-items: center; gap: 10px; color: var(--text); text-decoration: none; font-family: "Plus Jakarta Sans", sans-serif; font-weight: 700; white-space: nowrap; }
.nav-links { display: flex; gap: 20px; align-items: center; }
.nav-links a, .nav-btn-link {
  color: var(--muted);
  text-decoration: none;
  background: none;
  border: 0;
  font: inherit;
  font-size: 0.92rem;
  cursor: pointer;
  white-space: nowrap;
}
.nav-links a:hover, .nav-btn-link:hover { color: var(--text); }

.btn-primary {
  background: var(--blue);
  color: #fff;
  border: 0;
  border-radius: 10px;
  padding: 9px 16px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.btn-ghost {
  background: rgba(30, 41, 59, 0.7);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 8px 14px;
  cursor: pointer;
  white-space: nowrap;
}
.full-width { width: 100%; }

.hero { padding: 56px 0 36px; text-align: center; }
.eyebrow { color: var(--muted); font-size: 0.88rem; margin-bottom: 12px; }
.hero h1 { font-size: clamp(2.1rem, 4vw, 3.5rem); margin-bottom: 14px; }
.hero-sub { color: var(--muted); max-width: 64ch; margin: 0 auto 28px; }

.starter-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 14px;
  text-align: left;
}
.starter-card, .glass-card {
  background: var(--glass);
  backdrop-filter: blur(18px);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 18px;
}
.starter-card { cursor: pointer; display: flex; flex-direction: column; gap: 6px; color: var(--text); text-align: left; }
.starter-card:hover { border-color: rgba(59, 130, 246, 0.5); }
.starter-cat, .card-meta { font-size: 0.78rem; color: var(--muted); }
.starter-title { font-weight: 600; font-size: 0.98rem; }

.workspace-section { padding: 16px 0 48px; }
.setup-banner {
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.4);
  border-radius: 12px;
  padding: 12px 16px;
  margin-bottom: 14px;
  font-size: 0.92rem;
}
.workspace-shell {
  display: grid;
  grid-template-columns: 270px 1fr;
  min-height: 600px;
  background: var(--glass);
  backdrop-filter: blur(18px);
  border: 1px solid var(--border);
  border-radius: 20px;
  overflow: hidden;
}
.sidebar { border-right: 1px solid var(--border); padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.sidebar-top { display: flex; flex-direction: column; gap: 10px; }
.sidebar input {
  width: 100%;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: rgba(7, 11, 24, 0.65);
  color: var(--text);
}
.chat-list { display: flex; flex-direction: column; gap: 6px; overflow-y: auto; max-height: 480px; }
.chat-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  cursor: pointer;
}
.chat-item.active { background: rgba(59, 130, 246, 0.16); border: 1px solid rgba(59, 130, 246, 0.35); }
.chat-item-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.88rem; }
.chat-del { background: none; border: 0; color: var(--muted); cursor: pointer; font-size: 1rem; }

.chat-main { display: flex; flex-direction: column; min-width: 0; }
.chat-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
}
.topbar-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.topbar-controls select {
  background: rgba(7, 11, 24, 0.8);
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 7px 10px;
}
.segmented { display: flex; background: rgba(7, 11, 24, 0.7); padding: 3px; border-radius: 10px; border: 1px solid var(--border); }
.seg-btn { background: none; border: 0; color: var(--muted); padding: 5px 10px; border-radius: 8px; cursor: pointer; font-size: 0.82rem; }
.seg-btn.active { background: var(--blue); color: #fff; }
.status-text { font-size: 0.82rem; color: var(--muted); font-family: "JetBrains Mono", monospace; }

.message-feed { flex: 1; padding: 18px; overflow-y: auto; max-height: 460px; display: flex; flex-direction: column; gap: 14px; }
.msg { max-width: 85%; padding: 14px 16px; border-radius: 14px; }
.msg.user { align-self: flex-end; background: rgba(59, 130, 246, 0.22); border: 1px solid rgba(59, 130, 246, 0.35); }
.msg.model { align-self: flex-start; background: rgba(15, 23, 42, 0.9); border: 1px solid var(--border); }
.msg.refusal { border-color: rgba(245, 158, 11, 0.55); background: rgba(245, 158, 11, 0.08); }
.msg pre { background: #040711; padding: 12px; border-radius: 10px; overflow-x: auto; position: relative; }
.followup-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.followup-btn {
  background: rgba(59, 130, 246, 0.12);
  color: #bfdbfe;
  border: 1px solid rgba(59, 130, 246, 0.3);
  border-radius: 10px;
  padding: 6px 12px;
  cursor: pointer;
  font-size: 0.84rem;
}

.composer { display: flex; gap: 10px; padding: 14px 16px; border-top: 1px solid var(--border); }
.composer textarea {
  flex: 1;
  resize: none;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: rgba(7, 11, 24, 0.75);
  color: var(--text);
  padding: 10px 14px;
  font: inherit;
}

.section-block { padding: 36px 0; }
.curriculum-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 16px; }
.curriculum-card { display: flex; flex-direction: column; gap: 10px; }
.modal { position: fixed; inset: 0; background: rgba(4, 7, 17, 0.78); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 50; }
.modal-card { width: min(620px, 100%); max-height: 85dvh; overflow-y: auto; }
.modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.hidden { display: none !important; }
.mobile-only { display: none; }

@media (max-width: 860px) {
  .nav-links { display: none; }
  .workspace-shell { grid-template-columns: 1fr; }
  .sidebar { display: none; }
  .sidebar.open { display: flex; }
  .mobile-only { display: inline-flex; }
}
`,
  },
  {
    path: "study-genie/static/js/app.js",
    language: "javascript",
    description: "Streaming SSE client, XSS-safe Markdown renderer, non-duplicating retry, quiz, and .md export",
    content: `const STORAGE_KEY = "study_genie_chats_v1";
const MAX_CHATS = 20;

let chats = loadChats();
let activeChatId = chats[0]?.id || createChat().id;
let abortController = null;
let quizData = [];
let quizState = { index: 0, score: 0, answers: {} };

const els = {
  chatList: document.getElementById("chatList"),
  chatSearch: document.getElementById("chatSearch"),
  messageFeed: document.getElementById("messageFeed"),
  chatForm: document.getElementById("chatForm"),
  chatInput: document.getElementById("chatInput"),
  sendBtn: document.getElementById("sendBtn"),
  stopBtn: document.getElementById("stopBtn"),
  languageSelect: document.getElementById("languageSelect"),
  providerStatus: document.getElementById("providerStatus"),
  setupBanner: document.getElementById("setupBanner"),
  sidebar: document.getElementById("sidebar"),
  quizModal: document.getElementById("quizModal"),
  quizBody: document.getElementById("quizBody"),
};

function loadChats() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveChats() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.slice(0, MAX_CHATS)));
}

function createChat() {
  const chat = {
    id: "chat_" + Date.now(),
    title: "New GenAI Session",
    language: els.languageSelect?.value || "auto",
    explainLevel: "beginner",
    messages: [],
  };
  chats.unshift(chat);
  chats = chats.slice(0, MAX_CHATS);
  saveChats();
  return chat;
}

function activeChat() {
  return chats.find((c) => c.id === activeChatId) || chats[0];
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderSafeMarkdown(raw) {
  const escaped = escapeHtml(raw || "");
  const codeBlocks = [];
  const withPlaceholders = escaped.replace(/\`\`\`(\\w*)\\n([\\s\\S]*?)\`\`\`/g, (_m, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push({ lang: lang || "python", code });
    return \`%%CODEBLOCK_\${idx}%%\`;
  });

  let html = withPlaceholders
    .replace(/^### (.+)$/gm, "<h4>$1</h4>")
    .replace(/^## (.+)$/gm, "<h3>$1</h3>")
    .replace(/\\*\\*(.+?)\\*\\*/g, "<strong>$1</strong>")
    .replace(/\`([^\`]+)\`/g, "<code>$1</code>")
    .replace(/^- (.+)$/gm, "<li>$1</li>")
    .replace(/\\n/g, "<br/>");

  codeBlocks.forEach((block, idx) => {
    const preHtml = \`<pre><button type="button" class="btn-ghost copy-code-btn" data-code="\${block.code}">Copy</button><code>\${block.code}</code></pre>\`;
    html = html.replace(\`%%CODEBLOCK_\${idx}%%\`, preHtml);
  });
  return html;
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
}

function renderSidebar() {
  const q = (els.chatSearch.value || "").toLowerCase();
  els.chatList.innerHTML = "";
  chats
    .filter((c) => c.title.toLowerCase().includes(q))
    .forEach((chat) => {
      const row = document.createElement("div");
      row.className = "chat-item" + (chat.id === activeChatId ? " active" : "");
      const titleSpan = document.createElement("span");
      titleSpan.className = "chat-item-title";
      titleSpan.textContent = chat.title;
      titleSpan.addEventListener("click", () => {
        activeChatId = chat.id;
        renderAll();
      });

      const delBtn = document.createElement("button");
      delBtn.className = "chat-del";
      delBtn.textContent = "×";
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        chats = chats.filter((c) => c.id !== chat.id);
        if (!chats.length) createChat();
        if (activeChatId === chat.id) activeChatId = chats[0].id;
        saveChats();
        renderAll();
      });

      row.appendChild(titleSpan);
      row.appendChild(delBtn);
      els.chatList.appendChild(row);
    });
}

function renderMessages() {
  const chat = activeChat();
  els.messageFeed.innerHTML = "";
  if (!chat.messages.length) {
    const empty = document.createElement("div");
    empty.className = "msg model";
    empty.textContent = "Ask any Generative AI question—or click a starter prompt above to begin.";
    els.messageFeed.appendChild(empty);
    return;
  }

  chat.messages.forEach((msg, idx) => {
    const card = document.createElement("div");
    card.className = "msg " + msg.role + (msg.isRefusal ? " refusal" : "");

    if (msg.role === "user") {
      card.textContent = msg.content;
    } else {
      card.innerHTML = renderSafeMarkdown(msg.content || (msg.streaming ? "Thinking..." : ""));
      if (msg.error) {
        const retryBtn = document.createElement("button");
        retryBtn.className = "btn-ghost";
        retryBtn.textContent = "Retry";
        retryBtn.addEventListener("click", () => retryAssistantMessage(idx));
        card.appendChild(retryBtn);
      }
      if (!msg.isRefusal && Array.isArray(msg.followUps) && msg.followUps.length) {
        const row = document.createElement("div");
        row.className = "followup-row";
        msg.followUps.forEach((q) => {
          const btn = document.createElement("button");
          btn.className = "followup-btn";
          btn.textContent = q;
          btn.addEventListener("click", () => sendPrompt(q));
          row.appendChild(btn);
        });
        card.appendChild(row);
      }
    }
    els.messageFeed.appendChild(card);
  });
  els.messageFeed.scrollTop = els.messageFeed.scrollHeight;
}

async function streamTurn(chat, promptText, assistantIndex) {
  abortController = new AbortController();
  els.stopBtn.classList.remove("hidden");
  els.sendBtn.disabled = true;

  const history = chat.messages
    .slice(0, assistantIndex - 1)
    .filter((m) => !m.error)
    .slice(-14)
    .map((m) => ({ role: m.role, content: m.content }));

  try {
    const res = await fetch("/api/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: abortController.signal,
      body: JSON.stringify({
        message: promptText,
        history,
        language: chat.language,
        explainLevel: chat.explainLevel,
      }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Request failed");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\\n\\n");
      buffer = blocks.pop() || "";

      for (const block of blocks) {
        const eventMatch = block.match(/^event:\\s*(.+)$/m);
        const dataMatch = block.match(/^data:\\s*(.+)$/m);
        if (!eventMatch || !dataMatch) continue;
        const ev = eventMatch[1].trim();
        const data = JSON.parse(dataMatch[1]);
        const target = chat.messages[assistantIndex];
        if (ev === "token") {
          target.content += data.text || "";
          renderMessages();
        } else if (ev === "done") {
          target.content = data.content || target.content;
          target.isRefusal = Boolean(data.isRefusal);
          target.followUps = data.followUps || [];
          target.streaming = false;
          saveChats();
          renderMessages();
        } else if (ev === "error") {
          throw new Error(data.error || "Stream error");
        }
      }
    }
  } catch (err) {
    const target = chat.messages[assistantIndex];
    if (err.name === "AbortError") {
      target.streaming = false;
    } else {
      target.content = err.message || "Request failed.";
      target.error = true;
      target.streaming = false;
    }
    saveChats();
    renderMessages();
  } finally {
    els.stopBtn.classList.add("hidden");
    els.sendBtn.disabled = false;
    abortController = null;
  }
}

async function sendPrompt(text) {
  const clean = text.trim();
  if (!clean) return;
  const chat = activeChat();
  if (!chat.messages.length) {
    chat.title = clean.slice(0, 40);
  }
  chat.messages.push({ role: "user", content: clean });
  chat.messages.push({ role: "model", content: "", streaming: true, followUps: [] });
  saveChats();
  renderAll();
  await streamTurn(chat, clean, chat.messages.length - 1);
}

async function retryAssistantMessage(assistantIdx) {
  const chat = activeChat();
  const prevUser = chat.messages[assistantIdx - 1];
  if (!prevUser || prevUser.role !== "user") return;
  // Reset assistant placeholder in place so user message is never duplicated
  chat.messages[assistantIdx] = { role: "model", content: "", streaming: true, followUps: [] };
  renderMessages();
  await streamTurn(chat, prevUser.content, assistantIdx);
}

function renderAll() {
  renderSidebar();
  renderMessages();
}

async function checkHealth() {
  const res = await fetch("/api/health");
  const data = await res.json();
  if (data.primaryProvider === "none") {
    els.providerStatus.textContent = "No key configured";
    els.setupBanner.classList.remove("hidden");
  } else {
    els.providerStatus.textContent = \`\${data.primaryProvider.toUpperCase()} · \${data.model}\`;
  }
}

els.chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const val = els.chatInput.value;
  els.chatInput.value = "";
  sendPrompt(val);
});
els.stopBtn.addEventListener("click", () => abortController?.abort());
els.chatSearch.addEventListener("input", renderSidebar);
els.languageSelect.addEventListener("change", () => {
  activeChat().language = els.languageSelect.value;
  saveChats();
});
document.querySelectorAll(".seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeChat().explainLevel = btn.dataset.level;
    saveChats();
  });
});
document.querySelectorAll(".starter-card, .ask-card-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.getElementById("chat").scrollIntoView({ behavior: "smooth" });
    sendPrompt(btn.dataset.prompt);
  });
});
document.getElementById("newChatTopBtn").addEventListener("click", () => {
  activeChatId = createChat().id;
  renderAll();
});
document.getElementById("newChatSideBtn").addEventListener("click", () => {
  activeChatId = createChat().id;
  renderAll();
});
document.getElementById("clearChatBtn").addEventListener("click", () => {
  activeChat().messages = [];
  saveChats();
  renderAll();
});
document.getElementById("exportNotesBtn").addEventListener("click", () => {
  const chat = activeChat();
  const md = chat.messages.map((m) => \`### \${m.role.toUpperCase()}\\n\\n\${m.content}\`).join("\\n\\n---\\n\\n");
  const blob = new Blob([\`# \${chat.title}\\n\\n\${md}\`], { type: "text/markdown" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "study-genie-notes.md";
  a.click();
});
document.addEventListener("click", (e) => {
  if (e.target.classList.contains("copy-code-btn")) {
    copyText(e.target.dataset.code || "");
    e.target.textContent = "Copied";
    setTimeout(() => (e.target.textContent = "Copy"), 1200);
  }
});
document.getElementById("toggleSidebarBtn").addEventListener("click", () => {
  els.sidebar.classList.toggle("open");
});

async function openQuizModal() {
  els.quizModal.classList.remove("hidden");
  if (!quizData.length) {
    const res = await fetch("/api/quiz");
    const data = await res.json();
    quizData = data.questions || [];
  }
  quizState = { index: 0, score: 0, answers: {} };
  renderQuiz();
}

function renderQuiz() {
  if (!quizData.length) {
    els.quizBody.textContent = "Loading quiz...";
    return;
  }
  if (quizState.index >= quizData.length) {
    els.quizBody.innerHTML = \`<p><strong>Score: \${quizState.score} / \${quizData.length}</strong></p>\`;
    const retake = document.createElement("button");
    retake.className = "btn-primary";
    retake.textContent = "Retake Quiz";
    retake.addEventListener("click", () => {
      quizState = { index: 0, score: 0, answers: {} };
      renderQuiz();
    });
    els.quizBody.appendChild(retake);
    return;
  }
  const q = quizData[quizState.index];
  els.quizBody.innerHTML = "";
  const title = document.createElement("h3");
  title.textContent = \`\${quizState.index + 1}. \${q.question}\`;
  els.quizBody.appendChild(title);
  q.options.forEach((opt, optIdx) => {
    const btn = document.createElement("button");
    btn.className = "btn-ghost full-width";
    btn.style.marginBottom = "8px";
    btn.style.textAlign = "left";
    btn.textContent = opt;
    btn.addEventListener("click", () => {
      if (optIdx === q.correctIndex) quizState.score += 1;
      quizState.index += 1;
      renderQuiz();
    });
    els.quizBody.appendChild(btn);
  });
}

document.getElementById("openQuizNav").addEventListener("click", openQuizModal);
document.getElementById("openQuizAbout").addEventListener("click", openQuizModal);
document.getElementById("closeQuizBtn").addEventListener("click", () => {
  els.quizModal.classList.add("hidden");
});

checkHealth();
renderAll();
`,
  },
  {
    path: "study-genie/requirements.txt",
    language: "text",
    description: "Pinned Python dependencies for Study Genie FastAPI server",
    content: `fastapi==0.115.6
uvicorn[standard]==0.34.0
jinja2==3.1.5
pydantic==2.10.4
python-dotenv==1.0.1
google-genai==1.5.0
groq==0.18.0
`,
  },
  {
    path: "study-genie/.env.example",
    language: "bash",
    description: "Safe environment variable template (never commit real API keys)",
    content: `# Required primary provider key (Google AI Studio)
GEMINI_API_KEY=

# Optional automatic failover provider key
GROQ_API_KEY=

# Default models
GEMINI_MODEL=gemini-2.5-flash
GROQ_MODEL=llama-3.3-70b-versatile

# Optional comma-separated allowed CORS origins for production
ALLOWED_ORIGINS=
`,
  },
  {
    path: "study-genie/.gitignore",
    language: "text",
    description: "Protects .env secrets, Python caches, and virtual environments from Git commits",
    content: `.env
__pycache__/
*.py[cod]
venv/
.venv/
.DS_Store
`,
  },
  {
    path: "study-genie/render.yaml",
    language: "yaml",
    description: "Render.com Python Web Service Blueprint for one-click cloud deployment",
    content: `services:
  - type: web
    name: study-genie-workshop
    runtime: python
    buildCommand: pip install -r requirements.txt
    startCommand: uvicorn main:app --host 0.0.0.0 --port $PORT
    envVars:
      - key: GEMINI_API_KEY
        sync: false
      - key: GROQ_API_KEY
        sync: false
      - key: GEMINI_MODEL
        value: gemini-2.5-flash
      - key: GROQ_MODEL
        value: llama-3.3-70b-versatile
`,
  },
  {
    path: "study-genie/README.md",
    language: "markdown",
    description: "Step-by-step local Python venv setup and free Render.com deployment guide",
    content: `# Study Genie — Python Generative AI Workshop Assistant

A security-hardened **FastAPI + Gemini + Groq** Generative AI tutor built for Python learners.

## 1. Local Setup (Python 3.11+)

\`\`\`bash
# 1. Create and activate a virtual environment
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\\Scripts\\activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Configure environment variables safely
cp .env.example .env
# Edit .env and paste your GEMINI_API_KEY (and optional GROQ_API_KEY)

# 4. Run the FastAPI server
python main.py
# Open http://localhost:8000 in your browser
\`\`\`

## 2. Deploy Free on Render.com

1. Push the \`study-genie/\` folder to a GitHub repository (verify \`.env\` is ignored by \`.gitignore\`).
2. Sign in to **Render.com** -> **New +** -> **Web Service** and connect your repository.
3. Render automatically detects \`render.yaml\`, or set:
   - **Build Command**: \`pip install -r requirements.txt\`
   - **Start Command**: \`uvicorn main:app --host 0.0.0.0 --port $PORT\`
4. Open **Environment** -> **Environment Variables** in Render and add:
   - \`GEMINI_API_KEY\` = your Google AI Studio key
   - \`GROQ_API_KEY\` = your optional Groq fallback key
5. Click **Create Web Service** and share the live HTTPS URL with workshop attendees!

## 3. Connect Custom Domain (\`studygenie.com\`)

1. Register or open DNS management for \`studygenie.com\`.
2. In your hosting provider (Render Custom Domains or Google Cloud Run Domain Mappings), add \`studygenie.com\` and \`www.studygenie.com\`.
3. Add the provided \`A\` / \`CNAME\` DNS records at your registrar and set \`ALLOWED_ORIGINS=https://studygenie.com,https://www.studygenie.com\` in environment variables.
`,
  },
];
