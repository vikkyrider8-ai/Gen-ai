import React, { useState } from "react";
import { ArrowUpRight, Code2 } from "lucide-react";
import type { StarterPrompt } from "../types";

interface HeroSectionProps {
  starterPrompts: StarterPrompt[];
  onSelectPrompt: (prompt: string) => void;
  onOpenWorkshopCode: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  starterPrompts,
  onSelectPrompt,
  onOpenWorkshopCode,
}) => {
  const [crestFailed, setCrestFailed] = useState(false);

  return (
    <section id="home" className="mx-auto max-w-[1280px] px-4 pt-10 pb-10 sm:px-6 sm:pt-14 sm:pb-12">
      <div className="mx-auto max-w-3xl text-center">
        {!crestFailed && (
          <img
            src="/src/assets/images/study_genie_brain_logo_1797151549832.jpg"
            alt="Study Genie neural brain logo"
            referrerPolicy="no-referrer"
            onError={() => setCrestFailed(true)}
            className="mx-auto mb-5 h-20 w-20 rounded-2xl border border-blue-400/35 bg-[#070b18] object-cover shadow-lg sm:h-24 sm:w-24"
          />
        )}
        <p className="mb-3 text-sm font-medium text-slate-400">
          Generative AI Workshop <span aria-hidden="true">·</span> Python Learners Edition{" "}
          <span aria-hidden="true">·</span> Multilingual Tutor
        </p>

        <h1 className="mx-auto max-w-2xl text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.5rem] lg:leading-[1.1]">
          Learn Generative AI. One Question at a Time.
        </h1>

        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-[17px]">
          Master how LLMs, Transformers, RAG pipelines, and Diffusion models are actually built.
          Start with beginner-friendly analogies or switch straight to Builder architecture and Python code.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <a
            href="#chat"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById("chat")?.scrollIntoView({ behavior: "smooth" });
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-blue-400"
          >
            <span>Start Learning in Chat</span>
            <ArrowUpRight className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={onOpenWorkshopCode}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/70 px-5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800/80 focus-visible:outline-2 focus-visible:outline-blue-400"
          >
            <Code2 className="h-4 w-4 text-violet-400" />
            <span>View Python FastAPI Code</span>
          </button>
        </div>
      </div>

      {/* 6 Clickable Starter Prompt Cards */}
      <div className="mt-10 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {starterPrompts.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectPrompt(item.prompt)}
            className="glass-panel group flex cursor-pointer flex-col items-start justify-between rounded-2xl p-4.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-blue-500/50 focus-visible:outline-2 focus-visible:outline-blue-400"
          >
            <span className="text-xs font-medium text-slate-400">{item.category}</span>
            <div className="mt-1.5 flex w-full items-center justify-between gap-3">
              <span className="text-[15px] font-semibold text-slate-100 group-hover:text-white">
                {item.title}
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-blue-400" />
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
