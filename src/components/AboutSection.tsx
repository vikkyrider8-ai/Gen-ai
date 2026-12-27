import React from "react";
import { Award, Code2, ShieldCheck } from "lucide-react";

interface AboutSectionProps {
  onOpenQuiz: () => void;
  onOpenWorkshopCode: () => void;
}

export const AboutSection: React.FC<AboutSectionProps> = ({
  onOpenQuiz,
  onOpenWorkshopCode,
}) => {
  return (
    <section id="about" className="mx-auto max-w-[1280px] px-4 pt-8 pb-20 sm:px-6">
      <div className="glass-panel rounded-3xl p-6 sm:p-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-7">
            <p className="text-sm font-medium text-violet-400">About This Workshop</p>
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Built to Teach Both GenAI Theory and Real Production Safeguards
            </h2>
            <p className="text-[15px] leading-relaxed text-slate-300">
              Study Genie pairs an approachable multilingual Generative AI tutor with a transparent,
              security-hardened architecture. Every conversation runs through server-side API keys,
              sliding-window IP rate limiting, two-layer GenAI domain guardrails, and automatic
              provider failover so live workshop classrooms stay reliable.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={onOpenQuiz}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
              >
                <Award className="h-4 w-4" />
                <span>Take 5-Question Quiz</span>
              </button>
              <button
                type="button"
                onClick={onOpenWorkshopCode}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-800"
              >
                <Code2 className="h-4 w-4 text-violet-400" />
                <span>Download Python FastAPI Project</span>
              </button>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-5">
            <div className="glass-subtle rounded-2xl p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>Security &amp; Quota Protection</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                API keys live exclusively on the server, chat requests are rate-limited to 15 per
                minute per IP, and all Markdown output is escaped into safe React components.
              </p>
            </div>

            <div className="glass-subtle rounded-2xl p-4">
              <p className="text-sm font-semibold text-white">2-Layer GenAI Domain Guardrails</p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Prompt-injection attempts are caught before calling any model, and off-topic requests
                are politely redirected back to Generative AI concepts in your selected language.
              </p>
            </div>

            <div className="glass-subtle rounded-2xl p-4">
              <p className="text-sm font-semibold text-white">Automatic Provider Failover</p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Streams via Google Gemini by default and seamlessly fails over to Groq Llama 3.3
                70B when configured if rate limits or timeouts occur.
              </p>
            </div>
          </div>
        </div>
      </div>

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/70 pt-6 text-xs text-slate-500">
        <span>Study Genie · studygenie.com</span>
        <span>English · తెలుగు · हिन्दी · Localhost &amp; Cloud Ready</span>
      </footer>
    </section>
  );
};
