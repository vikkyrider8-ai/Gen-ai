import React, { useEffect, useState } from "react";
import { Check, Copy, Download, FileCode2, FolderArchive, Terminal, X } from "lucide-react";
import type { WorkshopFile } from "../types";
import { copyToClipboard } from "../utils/clipboard";
import { buildZipBlob } from "../utils/zipBuilder";

interface WorkshopCodeDrawerProps {
  open: boolean;
  files: WorkshopFile[];
  onClose: () => void;
}

export const WorkshopCodeDrawer: React.FC<WorkshopCodeDrawerProps> = ({
  open,
  files,
  onClose,
}) => {
  const [selectedPath, setSelectedPath] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"code" | "deploy">("code");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (files.length > 0 && !selectedPath) {
      setSelectedPath(files[0].path);
    }
  }, [files, selectedPath]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const currentFile = files.find((f) => f.path === selectedPath) || files[0];

  const handleCopyFile = async () => {
    if (!currentFile) return;
    const ok = await copyToClipboard(currentFile.content);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  const handleDownloadSingle = () => {
    if (!currentFile) return;
    const blob = new Blob([currentFile.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = currentFile.path.split("/").pop() || "file.txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = () => {
    if (files.length === 0) return;
    const zipBlob = buildZipBlob(files.map((f) => ({ path: f.path, content: f.content })));
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "study-genie-python-fastapi.zip";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#040711]/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workshop-drawer-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-5xl flex-col border-l border-slate-800 bg-[#070b18] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div>
            <p className="text-xs font-medium text-violet-400">
              Complete Python Reference Codebase · {files.length} Files
            </p>
            <h2 id="workshop-drawer-title" className="text-lg font-bold text-white">
              Python FastAPI Workshop Source &amp; Deployment
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950/70 p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab("code")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium ${
                  activeTab === "code" ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"
                }`}
              >
                <FileCode2 className="h-3.5 w-3.5" />
                <span>Source Files</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("deploy")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium ${
                  activeTab === "deploy" ? "bg-blue-600 text-white" : "text-slate-300 hover:text-white"
                }`}
              >
                <Terminal className="h-3.5 w-3.5" />
                <span>Run &amp; Deploy</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={files.length === 0}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
            >
              <FolderArchive className="h-3.5 w-3.5" />
              <span>Download ZIP</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close workshop code drawer"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-700/70 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {activeTab === "code" ? (
          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            {/* File Selector List */}
            <aside className="w-full shrink-0 overflow-y-auto border-b border-slate-800 bg-slate-950/50 p-3 md:w-72 md:border-r md:border-b-0">
              <div className="space-y-1">
                {files.map((file) => {
                  const active = currentFile?.path === file.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`flex w-full cursor-pointer flex-col rounded-xl px-3 py-2 text-left transition-colors ${
                        active
                          ? "border border-blue-500/40 bg-blue-500/15 text-white"
                          : "border border-transparent text-slate-300 hover:bg-slate-900"
                      }`}
                    >
                      <span className="truncate font-mono text-xs font-medium">{file.path}</span>
                      <span className="mt-0.5 truncate text-[11px] text-slate-400">
                        {file.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Code Viewer */}
            <div className="flex min-w-0 flex-1 flex-col">
              {currentFile ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-slate-900/40 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-semibold text-blue-300">
                        {currentFile.path}
                      </p>
                      <p className="truncate text-xs text-slate-400">{currentFile.description}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyFile}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copied ? "Copied" : "Copy File"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadSingle}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex-1 overflow-auto bg-[#040711] p-4">
                    <pre className="text-[12.5px] leading-relaxed text-slate-200">
                      <code>{currentFile.content}</code>
                    </pre>
                  </div>
                </>
              ) : (
                <p className="p-6 text-sm text-slate-400">Loading workshop files...</p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 space-y-6 overflow-y-auto p-6">
            <div className="glass-panel rounded-2xl p-5">
              <h3 className="text-base font-bold text-white">
                1. Run Locally in Python (FastAPI + Uvicorn)
              </h3>
              <p className="mt-1 text-sm text-slate-300">
                Download the ZIP archive above, extract the <code className="text-blue-300">study-genie/</code>{" "}
                folder, and run these commands:
              </p>
              <pre className="mt-3 overflow-x-auto rounded-xl border border-slate-800 bg-[#040711] p-4 text-xs leading-relaxed text-blue-100">
                <code>{`cd study-genie
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\\Scripts\\activate
pip install -r requirements.txt
cp .env.example .env             # Add your GEMINI_API_KEY and optional GROQ_API_KEY
python main.py                   # Visit http://localhost:8000`}</code>
              </pre>
            </div>

            <div className="glass-panel rounded-2xl p-5">
              <h3 className="text-base font-bold text-white">
                2. Deploy Free on Render.com (Python Web Service)
              </h3>
              <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-300">
                <li>
                  Push the extracted <code className="text-blue-300">study-genie/</code> folder to GitHub (the
                  included <code className="text-blue-300">.gitignore</code> blocks <code className="text-blue-300">.env</code>).
                </li>
                <li>
                  In Render.com, select <strong>New +</strong> &rarr; <strong>Web Service</strong> and connect
                  your repository. Render reads <code className="text-blue-300">render.yaml</code> automatically.
                </li>
                <li>
                  In <strong>Environment &rarr; Environment Variables</strong>, add{" "}
                  <code className="text-blue-300">GEMINI_API_KEY</code> and optional{" "}
                  <code className="text-blue-300">GROQ_API_KEY</code>. Never commit real keys to Git.
                </li>
                <li>
                  Deploy and share the live HTTPS URL with workshop attendees.
                </li>
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
