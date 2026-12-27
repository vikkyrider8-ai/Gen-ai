import React, { useState } from "react";
import { Brain, Menu, Plus, X } from "lucide-react";

interface NavbarProps {
  onNewChat: () => void;
  onOpenQuiz: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onNewChat, onOpenQuiz }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const handleNavClick = (sectionId: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(sectionId);
    el?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070b18]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-4 py-3 sm:px-6">
        {/* Zone 1: Single-line Brand Wordmark with HD neural brain logo */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick("home");
          }}
          className="inline-flex shrink-0 items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-400"
        >
          {!logoFailed ? (
            <img
              src="/src/assets/images/study_genie_brain_logo_1797151549832.jpg"
              alt="Study Genie neural brain logo"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="h-9 w-9 shrink-0 rounded-xl border border-blue-400/35 bg-[#070b18] object-cover"
            />
          ) : (
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-400/35 bg-blue-500/15 text-blue-300">
              <Brain className="h-5 w-5" />
            </span>
          )}
          <span>Study Genie</span>
        </a>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav className="hidden items-center gap-7 text-sm font-medium text-slate-300 md:flex" aria-label="Primary">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick("home");
            }}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline hover:underline-offset-4"
          >
            Home
          </a>
          <a
            href="#chat"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick("chat");
            }}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline hover:underline-offset-4"
          >
            Chat
          </a>
          <a
            href="#explore"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick("explore");
            }}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline hover:underline-offset-4"
          >
            Explore GenAI
          </a>
          <button
            type="button"
            onClick={onOpenQuiz}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-white hover:underline hover:underline-offset-4"
          >
            Quiz
          </button>
          <a
            href="#about"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick("about");
            }}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline hover:underline-offset-4"
          >
            About
          </a>
        </nav>

        {/* Zone 3: 1 primary CTA (+ mobile menu toggle) */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              handleNavClick("chat");
            }}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-blue-400"
          >
            <Plus className="h-4 w-4" />
            <span>New Chat</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-900/70 text-slate-200 md:hidden"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-slate-800/80 bg-[#070b18]/95 px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-2 text-sm font-medium text-slate-200" aria-label="Mobile">
            <button
              type="button"
              onClick={() => handleNavClick("home")}
              className="rounded-lg px-3 py-2 text-left hover:bg-slate-800/60"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleNavClick("chat")}
              className="rounded-lg px-3 py-2 text-left hover:bg-slate-800/60"
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => handleNavClick("explore")}
              className="rounded-lg px-3 py-2 text-left hover:bg-slate-800/60"
            >
              Explore GenAI
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenQuiz();
              }}
              className="rounded-lg px-3 py-2 text-left hover:bg-slate-800/60"
            >
              Quiz
            </button>
            <button
              type="button"
              onClick={() => handleNavClick("about")}
              className="rounded-lg px-3 py-2 text-left hover:bg-slate-800/60"
            >
              About
            </button>
          </nav>
        </div>
      )}
    </header>
  );
};
