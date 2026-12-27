import React, { useState } from "react";
import { ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react";
import type { CurriculumCard } from "../types";

interface ExploreSectionProps {
  cards: CurriculumCard[];
  onAskCard: (prompt: string) => void;
}

export const ExploreSection: React.FC<ExploreSectionProps> = ({ cards, onAskCard }) => {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section id="explore" className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6">
      <div className="mb-8 max-w-2xl">
        <p className="text-sm font-medium text-blue-400">Workshop Curriculum</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Explore How Generative AI Works
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-300">
          Expand any module to inspect how the underlying architecture is built, or send the concept
          straight into Study Genie.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => {
          const isOpen = Boolean(expandedIds[card.id]);
          return (
            <article
              key={card.id}
              className="glass-panel flex flex-col justify-between rounded-2xl p-6"
            >
              <div>
                <div className="text-xs font-medium text-slate-400">
                  <span className="font-mono tabular-nums text-blue-400">{card.index}</span>{" "}
                  <span aria-hidden="true">·</span> {card.category}
                </div>

                <h3 className="mt-2 text-lg font-bold text-white">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{card.summary}</p>

                <button
                  type="button"
                  onClick={() => toggleExpand(card.id)}
                  className="mt-4 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-blue-300 transition-colors hover:text-blue-200"
                >
                  <span>{isOpen ? "Hide How It's Built" : "See How It's Built"}</span>
                  {isOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                {isOpen && (
                  <div className="mt-3 space-y-3 border-t border-slate-800/80 pt-3">
                    <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
                      {card.howItsBuilt.map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                    <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-[#050814] p-3 text-[12px] leading-relaxed text-blue-100">
                      <code>{card.pythonSnippet}</code>
                    </pre>
                  </div>
                )}
              </div>

              <div className="mt-5 pt-2">
                <button
                  type="button"
                  onClick={() => onAskCard(card.askPrompt)}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/80 px-4 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:border-blue-500/60 hover:bg-slate-800"
                >
                  <span>Ask Study Genie</span>
                  <ArrowUpRight className="h-4 w-4 text-blue-400" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
