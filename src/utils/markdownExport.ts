import type { Conversation } from "../types";

/**
 * Converts a Study Genie conversation into clean Markdown study notes and triggers download.
 */
export function exportConversationAsMarkdown(conversation: Conversation): void {
  const dateLabel = new Date(conversation.updatedAt || Date.now()).toLocaleString();
  const header = [
    `# ${conversation.title || "Study Genie Notes"}`,
    "",
    `- **Exported**: ${dateLabel}`,
    `- **Language Mode**: ${conversation.language}`,
    `- **Explain Level**: ${conversation.explainLevel}`,
    "",
    "---",
    "",
  ].join("\n");

  const body = conversation.messages
    .filter((m) => !m.error && m.content.trim().length > 0)
    .map((msg) => {
      const speaker = msg.role === "user" ? "Student Question" : "Study Genie";
      const providerNote =
        msg.role === "model" && msg.provider ? ` (${msg.provider.toUpperCase()})` : "";
      return `## ${speaker}${providerNote}\n\n${msg.content}`;
    })
    .join("\n\n---\n\n");

  const fullMarkdown = `${header}${body}\n`;
  const blob = new Blob([fullMarkdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const safeSlug = (conversation.title || "study-genie-notes")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${safeSlug || "study-genie-notes"}.md`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
