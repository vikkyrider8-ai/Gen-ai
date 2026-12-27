import type { NextFunction, Request, Response } from "express";
import { config, EXPLAIN_LEVEL_INSTRUCTIONS, SUPPORTED_LANGUAGES, type ExplainLevel, type LanguageCode } from "./config.ts";

export interface HistoryTurn {
  role: "user" | "model";
  content: string;
}

export interface ValidatedChatInput {
  message: string;
  history: HistoryTurn[];
  language: LanguageCode;
  explainLevel: ExplainLevel;
}

/**
 * Pure TypeScript sliding-window IP rate limiter.
 * Protects workshop API quotas from bursts (default: 15 req/min per IP).
 */
class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(ip: string): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const existing = (this.hits.get(ip) ?? []).filter((ts) => ts > cutoff);

    if (existing.length >= this.maxRequests) {
      const oldest = existing[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.hits.set(ip, existing);
      return { allowed: false, retryAfterSeconds };
    }

    existing.push(now);
    this.hits.set(ip, existing);

    // Occasional cleanup to keep memory bounded
    if (this.hits.size > 2000) {
      for (const [key, timestamps] of this.hits.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          this.hits.delete(key);
        }
      }
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }
}

const chatLimiter = new SlidingWindowRateLimiter(
  config.rateLimitMaxRequests,
  config.rateLimitWindowMs
);

export function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim().length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}

export function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
  const ip = getClientIp(req);
  const result = chatLimiter.check(ip);
  if (!result.allowed) {
    res.setHeader("Retry-After", String(result.retryAfterSeconds));
    res.status(429).json({
      error: `Too many questions from this network right now. Please wait ${result.retryAfterSeconds} seconds before asking again.`,
      retryAfterSeconds: result.retryAfterSeconds,
    });
    return;
  }
  next();
}

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.path.startsWith("/api")) {
    res.setHeader("X-Frame-Options", "DENY");
  }
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
}

export function corsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  if (origin && config.allowedOrigins.length > 0) {
    if (config.allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    } else if (req.method === "OPTIONS") {
      res.status(403).json({ error: "Origin not allowed." });
      return;
    }
  }

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
}

export function sanitizeText(raw: string): string {
  // Strip null bytes and normalize excessive control characters while preserving newlines/tabs
  return raw.replace(/\0/g, "").replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").trim();
}

export function validateChatPayload(
  body: unknown
): { ok: true; data: ValidatedChatInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const record = body as Record<string, unknown>;
  if (typeof record.message !== "string") {
    return { ok: false, error: "Message must be a non-empty string." };
  }

  const message = sanitizeText(record.message);
  if (!message) {
    return { ok: false, error: "Please enter a Generative AI question before sending." };
  }
  if (message.length > config.maxMessageLength) {
    return {
      ok: false,
      error: `Message is too long (${message.length} characters). Please keep questions under ${config.maxMessageLength} characters.`,
    };
  }

  const rawLanguage = typeof record.language === "string" ? record.language : "auto";
  const language: LanguageCode = Object.prototype.hasOwnProperty.call(
    SUPPORTED_LANGUAGES,
    rawLanguage
  )
    ? (rawLanguage as LanguageCode)
    : "auto";

  const rawLevel = typeof record.explainLevel === "string" ? record.explainLevel : "beginner";
  const explainLevel: ExplainLevel = Object.prototype.hasOwnProperty.call(
    EXPLAIN_LEVEL_INSTRUCTIONS,
    rawLevel
  )
    ? (rawLevel as ExplainLevel)
    : "beginner";

  const rawHistory = Array.isArray(record.history) ? record.history : [];
  const validHistory: HistoryTurn[] = [];

  for (const item of rawHistory) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    if (entry.role !== "user" && entry.role !== "model") continue;
    if (typeof entry.content !== "string") continue;

    const cleanContent = sanitizeText(entry.content);
    if (!cleanContent) continue;

    validHistory.push({
      role: entry.role,
      content: cleanContent.slice(0, 6000),
    });
  }

  // Cap conversation history to the last 14 turns
  const cappedHistory = validHistory.slice(-config.maxHistoryTurns);

  return {
    ok: true,
    data: {
      message,
      history: cappedHistory,
      language,
      explainLevel,
    },
  };
}
