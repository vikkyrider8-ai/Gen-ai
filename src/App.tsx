import { useCallback, useEffect, useRef, useState } from "react";
import { Navbar } from "./components/Navbar";
import { HeroSection } from "./components/HeroSection";
import { ChatWorkspace } from "./components/ChatWorkspace";
import { ExploreSection } from "./components/ExploreSection";
import { AboutSection } from "./components/AboutSection";
import { QuizModal } from "./components/QuizModal";
import { WorkshopCodeDrawer } from "./components/WorkshopCodeDrawer";
import type {
  ChatMessage,
  Conversation,
  CurriculumCard,
  ExplainLevel,
  HealthInfo,
  LanguageCode,
  QuizQuestion,
  StarterPrompt,
  WorkshopFile,
} from "./types";

const STORAGE_KEY = "study_genie_conversations_v1";
const MAX_SAVED_CHATS = 20;

function createEmptyConversation(): Conversation {
  return {
    id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: "New GenAI Session",
    updatedAt: Date.now(),
    language: "auto",
    explainLevel: "beginner", // Confirmed default: Beginner with simple analogies
    messages: [],
  };
}

function loadSavedConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createEmptyConversation()];
    const parsed = JSON.parse(raw) as Conversation[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createEmptyConversation()];
    }
    return parsed.slice(0, MAX_SAVED_CHATS).map((conv) => ({
      ...conv,
      messages: (conv.messages || []).map((m) => ({ ...m, streaming: false })),
    }));
  } catch {
    return [createEmptyConversation()];
  }
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>(loadSavedConversations);
  const [activeId, setActiveId] = useState<string>(() => conversations[0].id);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [starterPrompts, setStarterPrompts] = useState<StarterPrompt[]>([]);
  const [curriculumCards, setCurriculumCards] = useState<CurriculumCard[]>([]);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [workshopFiles, setWorkshopFiles] = useState<WorkshopFile[]>([]);
  const [quizOpen, setQuizOpen] = useState(false);
  const [codeDrawerOpen, setCodeDrawerOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const activeConversation =
    conversations.find((c) => c.id === activeId) || conversations[0];

  // Persist up to 20 conversations in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(conversations.slice(0, MAX_SAVED_CHATS))
      );
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [conversations]);

  // Fetch initial server metadata, curriculum, quiz bank, and Python workshop files
  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((data: HealthInfo) => setHealth(data))
      .catch(() => {});

    fetch("/api/curriculum")
      .then((r) => r.json())
      .then((data: { starterPrompts: StarterPrompt[]; cards: CurriculumCard[] }) => {
        setStarterPrompts(data.starterPrompts || []);
        setCurriculumCards(data.cards || []);
      })
      .catch(() => {});

    fetch("/api/quiz")
      .then((r) => r.json())
      .then((data: { questions: QuizQuestion[] }) => {
        setQuizQuestions(data.questions || []);
      })
      .catch(() => {});

    fetch("/api/workshop-code")
      .then((r) => r.json())
      .then((data: { files: WorkshopFile[] }) => {
        setWorkshopFiles(data.files || []);
      })
      .catch(() => {});
  }, []);

  const updateConversation = useCallback(
    (convId: string, updater: (prev: Conversation) => Conversation) => {
      setConversations((prevList) =>
        prevList.map((conv) => (conv.id === convId ? updater(conv) : conv))
      );
    },
    []
  );

  const handleNewChat = useCallback(() => {
    if (isStreaming) {
      abortRef.current?.abort();
    }
    const fresh = createEmptyConversation();
    setConversations((prev) => [fresh, ...prev].slice(0, MAX_SAVED_CHATS));
    setActiveId(fresh.id);
  }, [isStreaming]);

  const handleDeleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => {
        const remaining = prev.filter((c) => c.id !== id);
        if (remaining.length === 0) {
          const fresh = createEmptyConversation();
          setActiveId(fresh.id);
          return [fresh];
        }
        if (id === activeId) {
          setActiveId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeId]
  );

  const handleClearChat = useCallback(() => {
    if (isStreaming) return;
    updateConversation(activeConversation.id, (conv) => ({
      ...conv,
      title: "New GenAI Session",
      updatedAt: Date.now(),
      messages: [],
    }));
  }, [activeConversation.id, isStreaming, updateConversation]);

  const streamAssistantTurn = useCallback(
    async (
      convId: string,
      promptText: string,
      assistantMsgId: string,
      historyForApi: Array<{ role: "user" | "model"; content: string }>,
      language: LanguageCode,
      explainLevel: ExplainLevel
    ) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      const patchAssistant = (patch: Partial<ChatMessage>) => {
        updateConversation(convId, (conv) => ({
          ...conv,
          updatedAt: Date.now(),
          messages: conv.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, ...patch } : m
          ),
        }));
      };

      const appendAssistantText = (chunkText: string) => {
        updateConversation(convId, (conv) => ({
          ...conv,
          updatedAt: Date.now(),
          messages: conv.messages.map((m) =>
            m.id === assistantMsgId ? { ...m, content: m.content + chunkText } : m
          ),
        }));
      };

      let receivedAnyToken = false;
      let receivedDone = false;

      const processSseBlock = (block: string) => {
        const eventMatch = block.match(/^event:\s*(.+)$/m);
        const dataMatch = block.match(/^data:\s*(.+)$/m);
        if (!eventMatch || !dataMatch) return;
        const eventName = eventMatch[1].trim();
        const payload = JSON.parse(dataMatch[1]) as {
          text?: string;
          content?: string;
          isRefusal?: boolean;
          followUps?: string[];
          provider?: "gemini" | "groq" | "guardrail";
          model?: string;
          error?: string;
        };

        if (eventName === "meta") {
          patchAssistant({
            provider: payload.provider,
            model: payload.model,
          });
        } else if (eventName === "token" && payload.text) {
          receivedAnyToken = true;
          appendAssistantText(payload.text);
        } else if (eventName === "done") {
          receivedDone = true;
          patchAssistant({
            content: payload.content ?? "",
            isRefusal: Boolean(payload.isRefusal),
            followUps: payload.followUps ?? [],
            provider: payload.provider,
            model: payload.model,
            streaming: false,
          });
        } else if (eventName === "error") {
          throw new Error(payload.error || "Unable to generate response.");
        }
      };

      const callJsonFallback = async () => {
        const fallbackRes = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            message: promptText,
            history: historyForApi,
            language,
            explainLevel,
          }),
        });
        const data = (await fallbackRes.json().catch(() => ({}))) as {
          content?: string;
          isRefusal?: boolean;
          followUps?: string[];
          provider?: "gemini" | "groq" | "guardrail";
          model?: string;
          error?: string;
        };
        if (!fallbackRes.ok) {
          throw new Error(data.error || `Server returned status ${fallbackRes.status}`);
        }
        patchAssistant({
          content: data.content ?? "",
          isRefusal: Boolean(data.isRefusal),
          followUps: data.followUps ?? [],
          provider: data.provider,
          model: data.model,
          streaming: false,
        });
      };

      try {
        const res = await fetch("/api/chat/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            message: promptText,
            history: historyForApi,
            language,
            explainLevel,
          }),
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errJson.error || `Server returned status ${res.status}`);
        }

        if (!res.body) {
          await callJsonFallback();
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() ?? "";

          for (const block of blocks) {
            processSseBlock(block);
          }
        }

        if (buffer.trim()) {
          processSseBlock(buffer);
        }

        if (!receivedDone && !receivedAnyToken) {
          await callJsonFallback();
        } else if (!receivedDone) {
          patchAssistant({ streaming: false });
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          patchAssistant({ streaming: false });
        } else if (!receivedAnyToken && !receivedDone) {
          try {
            await callJsonFallback();
          } catch (fallbackErr) {
            const message =
              fallbackErr instanceof Error
                ? fallbackErr.message
                : "Something went wrong while contacting Study Genie.";
            patchAssistant({
              streaming: false,
              error: message,
            });
          }
        } else {
          const message =
            err instanceof Error
              ? err.message
              : "Something went wrong while contacting Study Genie.";
          patchAssistant({
            streaming: false,
            error: message,
          });
        }
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
      }
    },
    [updateConversation]
  );

  const handleSendMessage = useCallback(
    async (rawText: string) => {
      const clean = rawText.trim();
      if (!clean || isStreaming) return;

      const convId = activeConversation.id;
      const userMsgId = `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const assistantMsgId = `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      const historyForApi = activeConversation.messages
        .filter((m) => !m.error && m.content.trim().length > 0)
        .slice(-14)
        .map((m) => ({ role: m.role, content: m.content }));

      updateConversation(convId, (conv) => ({
        ...conv,
        title: conv.messages.length === 0 ? clean.slice(0, 44) : conv.title,
        updatedAt: Date.now(),
        messages: [
          ...conv.messages,
          { id: userMsgId, role: "user", content: clean },
          { id: assistantMsgId, role: "model", content: "", streaming: true, followUps: [] },
        ],
      }));

      await streamAssistantTurn(
        convId,
        clean,
        assistantMsgId,
        historyForApi,
        activeConversation.language,
        activeConversation.explainLevel
      );
    },
    [activeConversation, isStreaming, streamAssistantTurn, updateConversation]
  );

  /**
   * Retries a failed assistant response IN PLACE without duplicating the user message
   * in either the UI feed or the API conversationHistory.
   */
  const handleRetryMessage = useCallback(
    async (assistantIndex: number) => {
      if (isStreaming) return;
      const messages = activeConversation.messages;
      const targetAssistant = messages[assistantIndex];
      const precedingUser = messages[assistantIndex - 1];
      if (!targetAssistant || !precedingUser || precedingUser.role !== "user") {
        return;
      }

      const historyBeforeTurn = messages
        .slice(0, assistantIndex - 1)
        .filter((m) => !m.error && m.content.trim().length > 0)
        .slice(-14)
        .map((m) => ({ role: m.role, content: m.content }));

      // Reset existing assistant slot in place
      updateConversation(activeConversation.id, (conv) => ({
        ...conv,
        updatedAt: Date.now(),
        messages: conv.messages.map((m, idx) =>
          idx === assistantIndex
            ? {
                ...m,
                content: "",
                error: undefined,
                isRefusal: false,
                followUps: [],
                streaming: true,
              }
            : m
        ),
      }));

      await streamAssistantTurn(
        activeConversation.id,
        precedingUser.content,
        targetAssistant.id,
        historyBeforeTurn,
        activeConversation.language,
        activeConversation.explainLevel
      );
    },
    [activeConversation, isStreaming, streamAssistantTurn, updateConversation]
  );

  const handlePromptFromSection = useCallback(
    (prompt: string) => {
      document.getElementById("chat")?.scrollIntoView({ behavior: "smooth" });
      void handleSendMessage(prompt);
    },
    [handleSendMessage]
  );

  return (
    <div className="relative min-h-dvh bg-[#070b18] text-slate-100">
      {/* Ambient Deep-Navy Glow Orbs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 -left-24 z-0 h-[440px] w-[440px] rounded-full bg-blue-600/20 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -right-24 bottom-0 z-0 h-[460px] w-[460px] rounded-full bg-violet-600/20 blur-[140px]"
      />

      <div className="relative z-10">
        <Navbar
          onNewChat={handleNewChat}
          onOpenQuiz={() => setQuizOpen(true)}
        />

        <main>
          <HeroSection
            starterPrompts={starterPrompts}
            onSelectPrompt={handlePromptFromSection}
            onOpenWorkshopCode={() => setCodeDrawerOpen(true)}
          />

          <ChatWorkspace
            conversations={conversations}
            activeConversation={activeConversation}
            health={health}
            isStreaming={isStreaming}
            onSelectConversation={setActiveId}
            onDeleteConversation={handleDeleteConversation}
            onNewChat={handleNewChat}
            onClearChat={handleClearChat}
            onChangeLanguage={(lang) =>
              updateConversation(activeConversation.id, (conv) => ({
                ...conv,
                language: lang,
              }))
            }
            onChangeExplainLevel={(level) =>
              updateConversation(activeConversation.id, (conv) => ({
                ...conv,
                explainLevel: level,
              }))
            }
            onSendMessage={(msg) => void handleSendMessage(msg)}
            onRetryMessage={(idx) => void handleRetryMessage(idx)}
            onStopStreaming={() => abortRef.current?.abort()}
          />

          <ExploreSection
            cards={curriculumCards}
            onAskCard={handlePromptFromSection}
          />

          <AboutSection
            onOpenQuiz={() => setQuizOpen(true)}
            onOpenWorkshopCode={() => setCodeDrawerOpen(true)}
          />
        </main>
      </div>

      <QuizModal
        open={quizOpen}
        questions={quizQuestions}
        onClose={() => setQuizOpen(false)}
        onAskWhy={handlePromptFromSection}
      />

      <WorkshopCodeDrawer
        open={codeDrawerOpen}
        files={workshopFiles}
        onClose={() => setCodeDrawerOpen(false)}
      />
    </div>
  );
}
