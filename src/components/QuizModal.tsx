import React, { useEffect, useState } from "react";
import { ArrowUpRight, CheckCircle2, RotateCcw, X, XCircle } from "lucide-react";
import type { QuizQuestion } from "../types";

interface QuizModalProps {
  open: boolean;
  questions: QuizQuestion[];
  onClose: () => void;
  onAskWhy: (prompt: string) => void;
}

export const QuizModal: React.FC<QuizModalProps> = ({
  open,
  questions,
  onClose,
  onAskWhy,
}) => {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [open, onClose]);

  if (!open) return null;

  const currentQuestion = questions[currentIdx];
  const total = questions.length;
  const score = questions.reduce(
    (acc, q) => (selectedAnswers[q.id] === q.correctIndex ? acc + 1 : acc),
    0
  );

  const selectedOption = currentQuestion ? selectedAnswers[currentQuestion.id] : undefined;
  const hasAnsweredCurrent = selectedOption !== undefined;
  const isCurrentCorrect = currentQuestion && selectedOption === currentQuestion.correctIndex;

  const handleSelectOption = (optionIdx: number) => {
    if (!currentQuestion || hasAnsweredCurrent) return;
    setSelectedAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionIdx }));
  };

  const handleNext = () => {
    if (currentIdx + 1 < total) {
      setCurrentIdx((prev) => prev + 1);
    } else {
      setCompleted(true);
    }
  };

  const handleReset = () => {
    setCurrentIdx(0);
    setSelectedAnswers({});
    setCompleted(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040711]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quiz-modal-title"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-3xl p-6 shadow-2xl sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
          <div>
            <p className="text-xs font-medium text-blue-400">Interactive Knowledge Check</p>
            <h2 id="quiz-modal-title" className="text-xl font-bold text-white">
              GenAI Workshop Mini-Quiz
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quiz"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-700/70 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {questions.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">Loading quiz questions...</p>
        ) : completed ? (
          <div className="mt-6 space-y-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-5 text-center">
              <p className="text-sm text-slate-400">Your Workshop Score</p>
              <p className="mt-1 font-mono text-4xl font-bold tabular-nums text-white">
                {score} / {total}
              </p>
              <p className="mt-2 text-sm text-slate-300">
                {score === total
                  ? "Perfect score—you have a solid grasp of core GenAI architecture."
                  : "Review any missed concepts below and ask Study Genie for a deeper walkthrough."}
              </p>
            </div>

            <div className="space-y-3">
              {questions.map((q, idx) => {
                const chosen = selectedAnswers[q.id];
                const correct = chosen === q.correctIndex;
                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl border p-4 ${
                      correct
                        ? "border-emerald-500/35 bg-emerald-500/10"
                        : "border-amber-500/40 bg-amber-500/10"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-white">
                        {idx + 1}. {q.question}
                      </p>
                      <span className="shrink-0 text-xs font-semibold">
                        {correct ? (
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" /> Correct
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <XCircle className="h-4 w-4" /> Missed
                          </span>
                        )}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{q.explanation}</p>
                    {!correct && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onAskWhy(q.followUpPrompt);
                        }}
                        className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-500/25"
                      >
                        <span>Ask Study Genie why</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Retake Quiz</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{currentQuestion.topic}</span>
              <span className="font-mono tabular-nums">
                Question {currentIdx + 1} of {total}
              </span>
            </div>

            <h3 className="text-lg font-bold leading-snug text-white">
              {currentQuestion.question}
            </h3>

            <div className="space-y-2.5">
              {currentQuestion.options.map((opt, optIdx) => {
                const isSelected = selectedOption === optIdx;
                const isAnswer = optIdx === currentQuestion.correctIndex;

                let styleClass =
                  "border-slate-700/80 bg-slate-900/70 text-slate-200 hover:border-blue-500/50 hover:bg-slate-800/80";
                if (hasAnsweredCurrent) {
                  if (isAnswer) {
                    styleClass = "border-emerald-500/60 bg-emerald-500/15 text-emerald-100";
                  } else if (isSelected) {
                    styleClass = "border-amber-500/60 bg-amber-500/15 text-amber-100";
                  } else {
                    styleClass = "border-slate-800/70 bg-slate-950/40 text-slate-500";
                  }
                }

                return (
                  <button
                    key={optIdx}
                    type="button"
                    disabled={hasAnsweredCurrent}
                    onClick={() => handleSelectOption(optIdx)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm transition-colors disabled:cursor-default ${styleClass}`}
                  >
                    <span>{opt}</span>
                    {hasAnsweredCurrent && isAnswer && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    )}
                    {hasAnsweredCurrent && isSelected && !isAnswer && (
                      <XCircle className="h-4 w-4 shrink-0 text-amber-400" />
                    )}
                  </button>
                );
              })}
            </div>

            {hasAnsweredCurrent && (
              <div
                className={`rounded-2xl border p-4 ${
                  isCurrentCorrect
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-amber-500/40 bg-amber-500/10"
                }`}
              >
                <p className="text-xs font-semibold text-white">
                  {isCurrentCorrect ? "Correct answer" : "Not quite"}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-200">
                  {currentQuestion.explanation}
                </p>
                {!isCurrentCorrect && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onAskWhy(currentQuestion.followUpPrompt);
                    }}
                    className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/25"
                  >
                    <span>Ask Study Genie why</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <span className="font-mono text-xs tabular-nums text-slate-400">
                Score: {score}/{total}
              </span>
              <button
                type="button"
                disabled={!hasAnsweredCurrent}
                onClick={handleNext}
                className="cursor-pointer rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {currentIdx + 1 < total ? "Next Question" : "See Final Score"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
