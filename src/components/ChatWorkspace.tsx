import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  X,
} from "lucide-react";
import type {
  Conversation,
  ExplainLevel,
  HealthInfo,
  LanguageCode,
  LanguageOption,
} from "../types";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { exportConversationAsMarkdown } from "../utils/markdownExport";

interface ChatWorkspaceProps {
  conversations: Conversation[];
  activeConversation: Conversation;
  health: HealthInfo | null;
  isStreaming: boolean;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onNewChat: () => void;
  onClearChat: () => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onChangeExplainLevel: (level: ExplainLevel) => void;
  onSendMessage: (message: string) => void;
  onRetryMessage: (assistantIndex: number) => void;
  onStopStreaming: () => void;
}

const DEFAULT_LANGUAGES: LanguageOption[] = [
  { code: "auto", label: "Auto-Detect", shortLabel: "Auto", nativeName: "Auto" },
  { code: "en", label: "English", shortLabel: "EN", nativeName: "English" },
  { code: "te", label: "Telugu", shortLabel: "TE", nativeName: "తెలుగు" },
  { code: "hi", label: "Hindi", shortLabel: "HI", nativeName: "हिन्दी" },
];

const EXPLAIN_LEVEL_OPTIONS: Array<{ id: ExplainLevel; label: string }> = [
  { id: "beginner", label: "Beginner" },
  { id: "builder", label: "Builder: How It's Built" },
  { id: "deep-dive", label: "Deep-Dive" },
];

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  conversations,
  activeConversation,
  health,
  isStreaming,
  onSelectConversation,
  onDeleteConversation,
  onNewChat,
  onClearChat,
  onChangeLanguage,
  onChangeExplainLevel,
  onSendMessage,
  onRetryMessage,
  onStopStreaming,
}) => {
  const [input, setInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const feedRef = useRef<HTMLDivElement | null>(null);

  const languages = health?.supportedLanguages?.length
    ? health.supportedLanguages
    : DEFAULT_LANGUAGES;

  const filteredConversations = conversations.filter((conv) =>
    conv.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  // Determine active provider badge from latest AI response or server health
  const latestProviderMessage = [...activeConversation.messages]
    .reverse()
    .find((m) => m.role === "model" && m.provider && m.provider !== "guardrail");

  const activeProviderLabel = latestProviderMessage
    ? `${latestProviderMessage.provider?.toUpperCase()} · ${latestProviderMessage.model}`
    : health?.primaryProvider && health.primaryProvider !== "none"
    ? `${health.primaryProvider.toUpperCase()} · ${health.model}${
        health.fallbackReady ? " · Groq fallback ready" : ""
      }`
    : "API key not configured";

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [activeConversation.messages, isStreaming]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    setInput("");
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const trimmed = input.trim();
      if (!trimmed || isStreaming) return;
      setInput("");
      onSendMessage(trimmed);
    }
  };

  return (
    <section id="chat" className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6">
      {/* Helpful non-crashing setup banner if no provider key is set yet */}
      {health?.primaryProvider === "none" && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p>
            <strong>Setup needed for live AI responses:</strong> Add your{" "}
            <code className="rounded bg-amber-950/60 px-1.5 py-0.5 font-mono text-xs">
              GEMINI_API_KEY
            </code>{" "}
            (and optional{" "}
            <code className="rounded bg-amber-950/60 px-1.5 py-0.5 font-mono text-xs">
              GROQ_API_KEY
            </code>
            ) in <strong>Settings &gt; Secrets</strong> to activate streaming tutoring.
          </p>
        </div>
      )}

      <div className="glass-panel relative flex min-h-[640px] flex-col overflow-hidden rounded-3xl lg:flex-row">
        {/* Mobile Sidebar Backdrop */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-black/60 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        {/* Left Sidebar: Saved Chats in localStorage */}
        <aside
          className={`${
            sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          } fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col border-r border-slate-800/80 bg-[#0b1124]/95 p-4 transition-transform duration-200 lg:static lg:bg-slate-950/35`}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onNewChat();
                setSidebarOpen(false);
              }}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
            >
              <Plus className="h-4 w-4" />
              <span>New Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/70 text-slate-300 lg:hidden"
              aria-label="Close chat sidebar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats..."
              aria-label="Search saved chats"
              className="w-full rounded-xl border border-slate-800 bg-slate-950/70 py-2 pr-3 pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500/60 focus:outline-none"
            />
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Saved Sessions</span>
            <span className="font-mono tabular-nums">{conversations.length}/20</span>
          </div>

          <div className="mt-2 flex-1 space-y-1 overflow-y-auto pr-1">
            {filteredConversations.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-slate-500">No matching sessions</p>
            ) : (
              filteredConversations.map((conv) => {
                const isActive = conv.id === activeConversation.id;
                return (
                  <div
                    key={conv.id}
                    className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                      isActive
                        ? "border border-blue-500/35 bg-blue-500/15 text-white"
                        : "border border-transparent text-slate-300 hover:bg-slate-800/50"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        setSidebarOpen(false);
                      }}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{conv.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConversation(conv.id);
                      }}
                      aria-label={`Delete ${conv.title}`}
                      className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 opacity-80 transition-colors hover:bg-slate-700/70 hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Main Chat Area */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Chat Topbar Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 bg-slate-950/30 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-700/70 bg-slate-900/70 px-2.5 text-xs font-medium text-slate-200 lg:hidden"
              >
                {sidebarOpen ? (
                  <PanelLeftClose className="h-4 w-4" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" />
                )}
                <span>Chats</span>
              </button>

              <div className="flex items-center gap-2 text-xs text-slate-300">
                {isStreaming && (
                  <span
                    className="h-2 w-2 rounded-full bg-blue-400 animate-pulse"
                    aria-label="Streaming active"
                  />
                )}
                <span className="font-mono text-[12px] text-slate-300">{activeProviderLabel}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Language Selector */}
              <select
                aria-label="Tutor Language"
                value={activeConversation.language}
                onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
                className="h-9 cursor-pointer rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 text-xs font-medium text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.shortLabel} · {lang.label}
                  </option>
                ))}
              </select>

              {/* Explain Level Toggle */}
              <div
                role="group"
                aria-label="Explanation Depth"
                className="inline-flex flex-wrap items-center rounded-xl border border-slate-700/80 bg-slate-950/70 p-0.5"
              >
                {EXPLAIN_LEVEL_OPTIONS.map((opt) => {
                  const active = activeConversation.explainLevel === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeExplainLevel(opt.id)}
                      className={`cursor-pointer rounded-[10px] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        active
                          ? "bg-blue-600 text-white"
                          : "text-slate-300 hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => exportConversationAsMarkdown(activeConversation)}
                disabled={activeConversation.messages.length === 0}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export .md</span>
              </button>

              <button
                type="button"
                onClick={onClearChat}
                disabled={activeConversation.messages.length === 0 || isStreaming}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Chat</span>
              </button>
            </div>
          </div>

          {/* Message Feed */}
          <div ref={feedRef} className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6 max-h-[520px]">
            {activeConversation.messages.length === 0 ? (
              <div className="flex h-full min-h-[300px] flex-col items-center justify-center text-center">
                <div className="max-w-md space-y-2.5">
                  <h2 className="text-xl font-bold text-white">Ask Study Genie about Generative AI</h2>
                  <p className="text-sm leading-relaxed text-slate-400">
                    Currently tuned to <strong className="text-slate-200">{activeConversation.explainLevel}</strong>{" "}
                    depth. Try asking how Transformers work, how to build a Python RAG pipeline, or test the
                    GenAI-only guardrail.
                  </p>
                </div>
              </div>
            ) : (
              activeConversation.messages.map((msg, idx) => {
                if (msg.role === "user") {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl border border-blue-500/35 bg-blue-600/20 px-4 py-3 text-[15px] leading-relaxed text-slate-100 sm:max-w-[75%]">
                        {msg.content}
                      </div>
                    </div>
                  );
                }

                const isRefusal = Boolean(msg.isRefusal);
                return (
                  <div key={msg.id} className="flex justify-start">
                    <div
                      className={`w-full max-w-[92%] rounded-2xl border p-4 sm:max-w-[85%] sm:p-5 ${
                        isRefusal
                          ? "border-amber-500/45 bg-amber-500/10"
                          : msg.error
                          ? "border-rose-500/45 bg-rose-500/10"
                          : "border-slate-800/90 bg-slate-900/80"
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-2 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          {isRefusal ? (
                            <>
                              <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                              <span className="text-amber-300">GenAI Scope Guardrail</span>
                            </>
                          ) : msg.error ? (
                            <span className="text-rose-300">Request Error</span>
                          ) : (
                            <span>Study Genie</span>
                          )}
                        </span>
                        {msg.provider && msg.provider !== "guardrail" && (
                          <span className="font-mono text-[11px] text-slate-500">
                            {msg.provider} · {msg.model}
                          </span>
                        )}
                      </div>

                      {msg.error ? (
                        <div className="space-y-3">
                          <p className="text-sm text-rose-100">{msg.error}</p>
                          <button
                            type="button"
                            onClick={() => onRetryMessage(idx)}
                            disabled={isStreaming}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-100 transition-colors hover:bg-rose-500/25 disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Retry</span>
                          </button>
                        </div>
                      ) : msg.streaming && !msg.content ? (
                        <p className="text-sm text-slate-400">Thinking through your GenAI question...</p>
                      ) : (
                        <MarkdownRenderer content={msg.content} />
                      )}

                      {/* Smart Follow-Up Chips below valid non-refusal answers */}
                      {!isRefusal && !msg.streaming && !msg.error && msg.followUps && msg.followUps.length > 0 && (
                        <div className="mt-4 border-t border-slate-800/80 pt-3">
                          <p className="mb-2 text-xs font-medium text-slate-400">Explore next</p>
                          <div className="flex flex-wrap gap-2">
                            {msg.followUps.map((chip, cIdx) => (
                              <button
                                key={cIdx}
                                type="button"
                                disabled={isStreaming}
                                onClick={() => onSendMessage(chip)}
                                className="cursor-pointer rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-1.5 text-left text-xs font-medium text-blue-200 transition-colors hover:border-blue-400/60 hover:bg-blue-500/20 disabled:opacity-50"
                              >
                                {chip}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Input Composer */}
          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-800/80 bg-slate-950/40 p-3.5 sm:p-4"
          >
            <div className="flex items-end gap-2.5">
              <textarea
                rows={2}
                maxLength={2000}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about LLMs, RAG, Transformers, Diffusion, or Python GenAI..."
                aria-label="Ask a Generative AI question"
                className="max-h-36 min-h-[48px] flex-1 resize-y rounded-2xl border border-slate-700/80 bg-slate-950/80 px-4 py-3 text-[15px] text-slate-100 placeholder:text-slate-500 focus:border-blue-500/70 focus:outline-none"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  className="inline-flex h-12 cursor-pointer items-center gap-1.5 rounded-2xl border border-slate-600 bg-slate-800 px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-700"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-2xl bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>Ask</span>
                  <Send className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span>Strictly Generative AI tutoring · Press Enter to send, Shift+Enter for newline</span>
              <span className="font-mono tabular-nums">{input.length}/2000</span>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
};
