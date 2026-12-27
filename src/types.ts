export type LanguageCode = "auto" | "en" | "te" | "hi";
export type ExplainLevel = "beginner" | "builder" | "deep-dive";

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  shortLabel: string;
  nativeName: string;
}

export interface HealthInfo {
  status: string;
  primaryProvider: "gemini" | "groq" | "none";
  fallbackReady: boolean;
  model: string;
  supportedLanguages?: LanguageOption[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  content: string;
  provider?: "gemini" | "groq" | "guardrail";
  model?: string;
  isRefusal?: boolean;
  followUps?: string[];
  streaming?: boolean;
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  updatedAt: number;
  language: LanguageCode;
  explainLevel: ExplainLevel;
  messages: ChatMessage[];
}

export interface StarterPrompt {
  id: string;
  title: string;
  category: string;
  prompt: string;
}

export interface CurriculumCard {
  id: string;
  index: string;
  title: string;
  category: string;
  summary: string;
  howItsBuilt: string[];
  pythonSnippet: string;
  askPrompt: string;
}

export interface QuizQuestion {
  id: string;
  topic: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  followUpPrompt: string;
}

export interface WorkshopFile {
  path: string;
  language: string;
  description: string;
  content: string;
}
