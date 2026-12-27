import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import { copyToClipboard } from "../utils/clipboard";

interface MarkdownRendererProps {
  content: string;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-slate-700/60 bg-[#050814]">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-3.5 py-2 text-xs text-slate-400">
        <span className="font-mono">{language || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-blue-400"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Renders inline formatting (**bold**, *italic*, `inline code`) safely into React elements.
 * Never uses dangerouslySetInnerHTML or innerHTML.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      tokens.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      tokens.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic text-slate-200">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      tokens.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="rounded-md bg-slate-800/90 px-1.5 py-0.5 font-mono text-[0.86em] text-blue-200"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("|") && trimmed.endsWith("|") && trimmed.length > 2;
}

function isTableSeparator(line: string): boolean {
  return /^\|[\s:-]+(\|[\s:-]+)*\|$/.test(line.trim());
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  if (!content) return null;

  // Split first by fenced code blocks ```lang ... ```
  const segments: Array<{ type: "text"; value: string } | { type: "code"; lang: string; value: string }> = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", value: content.slice(lastIndex, match.index) });
    }
    segments.push({
      type: "code",
      lang: match[1] || "python",
      value: match[2].replace(/\n$/, ""),
    });
    lastIndex = fenceRegex.lastIndex;
  }
  if (lastIndex < content.length) {
    segments.push({ type: "text", value: content.slice(lastIndex) });
  }

  const renderTextBlock = (blockText: string, segIdx: number) => {
    const lines = blockText.split("\n");
    const nodes: React.ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Headings
      if (trimmed.startsWith("### ")) {
        nodes.push(
          <h4 key={`${segIdx}-h4-${i}`} className="mt-4 mb-1.5 text-[15px] font-semibold text-white">
            {renderInline(trimmed.slice(4), `${segIdx}-h4-${i}`)}
          </h4>
        );
        i++;
        continue;
      }
      if (trimmed.startsWith("## ")) {
        nodes.push(
          <h3 key={`${segIdx}-h3-${i}`} className="mt-4 mb-2 text-base font-bold text-white">
            {renderInline(trimmed.slice(3), `${segIdx}-h3-${i}`)}
          </h3>
        );
        i++;
        continue;
      }
      if (trimmed.startsWith("# ")) {
        nodes.push(
          <h3 key={`${segIdx}-h2-${i}`} className="mt-4 mb-2 text-lg font-bold text-white">
            {renderInline(trimmed.slice(2), `${segIdx}-h2-${i}`)}
          </h3>
        );
        i++;
        continue;
      }

      // Markdown tables
      if (isTableRow(trimmed) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
        const headers = splitTableCells(trimmed);
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && isTableRow(lines[i])) {
          rows.push(splitTableCells(lines[i]));
          i++;
        }
        nodes.push(
          <div key={`${segIdx}-tbl-${i}`} className="my-3 overflow-x-auto rounded-xl border border-slate-700/60">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-slate-900/90 text-xs font-semibold text-slate-300">
                <tr>
                  {headers.map((h, hIdx) => (
                    <th key={hIdx} className="border-b border-slate-700/60 px-3.5 py-2.5">
                      {renderInline(h, `${segIdx}-th-${i}-${hIdx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className="bg-slate-950/40">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3.5 py-2 text-slate-300">
                        {renderInline(cell, `${segIdx}-td-${i}-${rIdx}-${cIdx}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // Unordered list
      if (/^[-*]\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
          i++;
        }
        nodes.push(
          <ul key={`${segIdx}-ul-${i}`} className="my-2 list-disc space-y-1.5 pl-5 text-slate-200">
            {items.map((item, liIdx) => (
              <li key={liIdx} className="leading-relaxed">
                {renderInline(item, `${segIdx}-uli-${i}-${liIdx}`)}
              </li>
            ))}
          </ul>
        );
        continue;
      }

      // Ordered list
      if (/^\d+\.\s+/.test(trimmed)) {
        const items: string[] = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
          i++;
        }
        nodes.push(
          <ol key={`${segIdx}-ol-${i}`} className="my-2 list-decimal space-y-1.5 pl-5 text-slate-200">
            {items.map((item, liIdx) => (
              <li key={liIdx} className="leading-relaxed">
                {renderInline(item, `${segIdx}-oli-${i}-${liIdx}`)}
              </li>
            ))}
          </ol>
        );
        continue;
      }

      // Paragraph
      nodes.push(
        <p key={`${segIdx}-p-${i}`} className="my-2 leading-relaxed text-slate-200 first:mt-0 last:mb-0">
          {renderInline(trimmed, `${segIdx}-p-${i}`)}
        </p>
      );
      i++;
    }

    return nodes;
  };

  return (
    <div className="space-y-1 text-[15px]">
      {segments.map((seg, idx) =>
        seg.type === "code" ? (
          <CodeBlock key={`code-${idx}`} language={seg.lang} code={seg.value} />
        ) : (
          <React.Fragment key={`text-${idx}`}>{renderTextBlock(seg.value, idx)}</React.Fragment>
        )
      )}
    </div>
  );
};
