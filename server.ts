import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { config, SUPPORTED_LANGUAGES } from "./server/config.ts";
import {
  corsMiddleware,
  rateLimitMiddleware,
  securityHeadersMiddleware,
  validateChatPayload,
} from "./server/security.ts";
import { detectPromptInjection } from "./server/guardrails.ts";
import {
  generateTutorResponse,
  getHealthStatus,
  streamTutorResponse,
} from "./server/aiService.ts";
import { CURRICULUM_CARDS, QUIZ_QUESTIONS, STARTER_PROMPTS } from "./server/curriculumData.ts";
import { WORKSHOP_PYTHON_FILES } from "./server/workshopPythonFiles.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function toFriendlyErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : "Unable to reach the AI provider right now.";
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    return "The AI provider is temporarily busy. Please retry in a few seconds.";
  }
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return "The configured API key was rejected. Please verify your key in Settings > Secrets.";
  }
  if (raw.includes("No AI provider key is configured")) {
    return raw;
  }
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return "Unable to generate a response right now. Please try again.";
    }
  } catch {
    // Plain error string
  }
  return raw.length > 240 ? "Unable to generate a response right now. Please try again." : raw;
}

async function startServer() {
  const app = express();
  app.set("trust proxy", true);

  app.use(securityHeadersMiddleware);
  app.use(corsMiddleware);
  app.use(express.json({ limit: "64kb" }));

  const resolveBaseUrl = (req: express.Request): string => {
    const rawAppUrl = (process.env.APP_URL || "").trim();
    if (rawAppUrl && rawAppUrl !== "MY_APP_URL" && /^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/.*)?$/.test(rawAppUrl)) {
      return rawAppUrl.replace(/\/+$/, "");
    }
    const proto = req.protocol === "https" ? "https" : "http";
    const host = (req.get("host") || "").trim();
    if (/^[a-zA-Z0-9.-]+(:\d+)?$/.test(host)) {
      return `${proto}://${host}`;
    }
    return "https://studygenie.com";
  };

  // Search crawler endpoints for Google Search Console indexing
  app.get("/robots.txt", (req, res) => {
    const baseUrl = resolveBaseUrl(req);
    res.type("text/plain").send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`);
  });

  app.get("/sitemap.xml", (req, res) => {
    const baseUrl = resolveBaseUrl(req);
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      "  <url>",
      `    <loc>${baseUrl}/</loc>`,
      "    <changefreq>weekly</changefreq>",
      "    <priority>1.0</priority>",
      "  </url>",
      "</urlset>",
    ].join("\n");
    res.type("application/xml").send(xml);
  });

  // Health endpoint — never exposes key characters
  app.get("/api/health", (_req, res) => {
    res.json({
      ...getHealthStatus(),
      supportedLanguages: Object.values(SUPPORTED_LANGUAGES).map(({ code, label, shortLabel, nativeName }) => ({
        code,
        label,
        shortLabel,
        nativeName,
      })),
    });
  });

  // Curriculum & starter prompts
  app.get("/api/curriculum", (_req, res) => {
    res.json({
      starterPrompts: STARTER_PROMPTS,
      cards: CURRICULUM_CARDS,
    });
  });

  // Interactive 5-question workshop quiz
  app.get("/api/quiz", (_req, res) => {
    res.json({
      questions: QUIZ_QUESTIONS,
    });
  });

  // Complete Python FastAPI workshop reference files
  app.get("/api/workshop-code", (_req, res) => {
    res.json({
      projectName: "study-genie",
      files: WORKSHOP_PYTHON_FILES,
    });
  });

  // Non-streaming JSON fallback endpoint
  app.post("/api/chat", rateLimitMiddleware, async (req, res) => {
    const validated = validateChatPayload(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const { message, history, language, explainLevel } = validated.data;

    // Layer 1: Pure server-side prompt-injection & secret-exfiltration pre-filter
    const injection = detectPromptInjection(message, language);
    if (injection.blocked) {
      res.json({
        content: injection.refusalText,
        isRefusal: true,
        followUps: [],
        provider: "guardrail",
        model: "pre-filter",
      });
      return;
    }

    try {
      const result = await generateTutorResponse({
        message,
        history,
        language,
        explainLevel,
      });
      res.json(result);
    } catch (err) {
      res.status(503).json({
        error: toFriendlyErrorMessage(err),
      });
    }
  });

  // Streaming SSE endpoint
  app.post("/api/chat/stream", rateLimitMiddleware, async (req, res) => {
    const validated = validateChatPayload(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const { message, history, language, explainLevel } = validated.data;

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const sendEvent = (eventName: string, data: unknown) => {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    // Layer 1: Prompt-injection pre-filter
    const injection = detectPromptInjection(message, language);
    if (injection.blocked) {
      sendEvent("meta", { provider: "guardrail", model: "pre-filter" });
      sendEvent("token", { text: injection.refusalText ?? "" });
      sendEvent("done", {
        content: injection.refusalText ?? "",
        isRefusal: true,
        followUps: [],
        provider: "guardrail",
        model: "pre-filter",
      });
      res.end();
      return;
    }

    let clientClosed = false;
    res.on("close", () => {
      clientClosed = true;
    });

    try {
      for await (const chunk of streamTutorResponse({
        message,
        history,
        language,
        explainLevel,
      })) {
        if (clientClosed || res.writableEnded) break;
        if (chunk.type === "meta") {
          sendEvent("meta", { provider: chunk.provider, model: chunk.model });
        } else if (chunk.type === "token") {
          sendEvent("token", { text: chunk.text });
        } else if (chunk.type === "done") {
          sendEvent("done", {
            content: chunk.content,
            isRefusal: chunk.isRefusal,
            followUps: chunk.followUps,
            provider: chunk.provider,
            model: chunk.model,
          });
        }
      }
      res.end();
    } catch (err) {
      sendEvent("error", { error: toFriendlyErrorMessage(err) });
      res.end();
    }
  });

  // Serve Vite dev middleware in development or built static assets in production
  const distDir = path.resolve(__dirname, "dist");
  const isProduction = process.env.NODE_ENV === "production" && fs.existsSync(distDir);

  if (isProduction) {
    app.use(express.static(distDir, { index: false }));
    const indexHtmlTemplate = fs.readFileSync(path.join(distDir, "index.html"), "utf-8");
    app.get("*", (req, res) => {
      const safeOrigin = resolveBaseUrl(req);
      const html = indexHtmlTemplate
        .replaceAll("https://studygenie.com/", `${safeOrigin}/`)
        .replaceAll('content="/og-image.jpg"', `content="${safeOrigin}/og-image.jpg"`);
      res.type("text/html").send(html);
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(config.port, "0.0.0.0", () => {
    console.log(`Study Genie server listening on http://localhost:${config.port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start Study Genie server:", err);
  process.exit(1);
});
