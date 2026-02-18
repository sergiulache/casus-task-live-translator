import React, { useState } from "react";
import sampleDoc from "./sampleDoc.json";

// --- Types ---

type ParagraphStatus = "idle" | "pending" | "translating" | "done" | "error";

interface ParagraphState {
  id: string;
  status: ParagraphStatus;
  translatedText: string | null;
}

type SSEEvent =
  | { type: "start"; total: number }
  | { type: "paragraph_start"; id: string }
  | { type: "paragraph_done"; id: string; translatedText: string }
  | { type: "paragraph_error"; id: string; error: string }
  | { type: "done" };

// --- Helpers ---

function isHeading(p: { styles: string[] }): boolean {
  return (
    p.styles.includes("font-semibold") &&
    (p.styles.includes("text-2xl") || p.styles.includes("text-3xl"))
  );
}

function paraFont(p: { styles: string[] }): string {
  return isHeading(p) ? "var(--font-heading)" : "var(--font-body)";
}

// --- Sub-components ---

const BADGE_CONFIG: Record<ParagraphStatus, { label: string; cls: string }> = {
  idle: { label: "", cls: "hidden" },
  pending: { label: "PENDING", cls: "bg-slate-100 text-slate-400" },
  translating: { label: "TRANSLATING", cls: "bg-orange-100 text-orange-600 animate-pulse" },
  done: { label: "DONE", cls: "bg-green-100 text-green-700" },
  error: { label: "ERROR", cls: "bg-red-100 text-red-600" },
};

function StatusBadge({ status }: { status: ParagraphStatus }) {
  const { label, cls } = BADGE_CONFIG[status];
  return (
    <span
      className={`text-[10px] font-semibold uppercase tracking-widest px-1.5 py-0.5 rounded mb-1 inline-block ${cls}`}
      style={{ fontFamily: "var(--font-mono)" }}
    >
      {label}
    </span>
  );
}

function HighlightedText({ text }: { text: string }) {
  const parts = text.split(/(\{\{[^}]+\}\})/g);
  return (
    <>
      {parts.map((part, i) =>
        /^\{\{[^}]+\}\}$/.test(part) ? (
          <span
            key={i}
            style={{
              color: "var(--color-accent)",
              fontFamily: "var(--font-mono)",
              fontSize: "0.85em",
              background: "#fff7ed",
              borderRadius: 3,
              padding: "1px 4px",
            }}
          >
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

// --- Main App ---

const LANGUAGES = ["German", "Spanish", "French", "Italian", "Chinese", "Romanian"];

export default function App() {
  const [paragraphStates, setParagraphStates] = useState<ParagraphState[]>(
    sampleDoc.paragraphs.map((p) => ({ id: p.id, status: "idle", translatedText: null }))
  );
  const [targetLanguage, setTargetLanguage] = useState("German");
  const [isTranslating, setIsTranslating] = useState(false);

  const doneCount = paragraphStates.filter(
    (p) => p.status === "done" || p.status === "error"
  ).length;
  const hasStarted = paragraphStates.some((p) => p.status !== "idle");
  const progressPct =
    hasStarted ? Math.round((doneCount / sampleDoc.paragraphs.length) * 100) : 0;

  function handleEvent(event: SSEEvent) {
    switch (event.type) {
      case "paragraph_start":
        setParagraphStates((prev) =>
          prev.map((p) => (p.id === event.id ? { ...p, status: "translating" } : p))
        );
        break;
      case "paragraph_done":
        setParagraphStates((prev) =>
          prev.map((p) =>
            p.id === event.id
              ? { ...p, status: "done", translatedText: event.translatedText }
              : p
          )
        );
        break;
      case "paragraph_error":
        setParagraphStates((prev) =>
          prev.map((p) => (p.id === event.id ? { ...p, status: "error" } : p))
        );
        break;
    }
  }

  async function startTranslation() {
    setIsTranslating(true);
    setParagraphStates(
      sampleDoc.paragraphs.map((p) => ({ id: p.id, status: "pending", translatedText: null }))
    );

    let res: Response;
    try {
      res = await fetch("/translate/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paragraphs: sampleDoc.paragraphs.map((p) => ({ id: p.id, text: p.text })),
          targetLanguage,
        }),
      });
    } catch {
      setParagraphStates((prev) => prev.map((p) => ({ ...p, status: "error" })));
      setIsTranslating(false);
      return;
    }

    if (!res.ok || !res.body) {
      setParagraphStates((prev) => prev.map((p) => ({ ...p, status: "error" })));
      setIsTranslating(false);
      return;
    }

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        if (!frame.startsWith("data: ")) continue;
        try {
          handleEvent(JSON.parse(frame.slice(6)) as SSEEvent);
        } catch {
          // malformed frame — skip
        }
      }
    }

    setIsTranslating(false);
  }

  return (
    <div className="flex flex-col h-screen" style={{ background: "var(--color-canvas)" }}>
      {/* Top bar */}
      <header
        className="flex items-center gap-4 px-6 py-3 border-b shrink-0"
        style={{
          background: "var(--color-surface)",
          borderColor: "var(--color-border)",
          fontFamily: "var(--font-ui)",
        }}
      >
        <span
          className="text-xl font-bold tracking-tight mr-2"
          style={{ fontFamily: "var(--font-heading)", color: "var(--color-accent)" }}
        >
          Casus
        </span>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium" style={{ color: "var(--color-text-muted)" }}>
            Translate to
          </span>
          <select
            value={targetLanguage}
            onChange={(e) => setTargetLanguage(e.target.value)}
            disabled={isTranslating}
            className="text-sm rounded-md px-2 py-1 border cursor-pointer disabled:opacity-50"
            style={{
              borderColor: "var(--color-border)",
              color: "var(--color-text-primary)",
              background: "var(--color-surface)",
            }}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>

        {hasStarted && (
          <div className="flex items-center gap-2 flex-1 max-w-xs">
            <div className="h-1.5 flex-1 rounded-full overflow-hidden bg-slate-200">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%`, background: "var(--color-accent)" }}
              />
            </div>
            <span className="text-xs tabular-nums" style={{ color: "var(--color-text-muted)" }}>
              {progressPct}%
            </span>
          </div>
        )}

        <div className="ml-auto">
          <button
            onClick={startTranslation}
            disabled={isTranslating}
            className="px-4 py-1.5 rounded-md text-sm font-semibold text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            style={{ background: "var(--color-accent)" }}
          >
            {isTranslating ? "Translating\u2026" : "Translate"}
          </button>
        </div>
      </header>

      {/* Two-column document area */}
      <div className="grid grid-cols-2 flex-1 overflow-hidden">
        {/* Left — Original */}
        <div className="overflow-y-auto border-r" style={{ borderColor: "var(--color-border)" }}>
          <div
            className="sticky top-0 px-8 py-3 border-b z-10"
            style={{ background: "#f8fafc", borderColor: "var(--color-border)" }}
          >
            <span
              className="text-xs font-semibold uppercase tracking-widest"
              style={{ color: "var(--color-text-muted)", fontFamily: "var(--font-ui)" }}
            >
              Original Document
            </span>
          </div>
          <div className="px-8 py-6">
            {sampleDoc.paragraphs.map((p) => (
              <p
                key={p.id}
                className={p.styles.join(" ")}
                style={{ fontFamily: paraFont(p), color: "var(--color-text-body)" }}
              >
                {p.text}
              </p>
            ))}
          </div>
        </div>

        {/* Right — Translation */}
        <div className="overflow-y-auto">
          <div
            className="sticky top-0 px-8 py-3 border-b z-10"
            style={{ background: "#f8fafc", borderColor: "var(--color-border)" }}
          >
            <span
              className="text-xs font-semibold uppercase tracking-widest"
              style={{ color: "var(--color-text-muted)", fontFamily: "var(--font-ui)" }}
            >
              {targetLanguage} Translation
            </span>
          </div>
          <div className="px-8 py-6">
            {sampleDoc.paragraphs.map((p) => {
              const state = paragraphStates.find((s) => s.id === p.id)!;
              return (
                <div key={p.id} className="mb-1">
                  <StatusBadge status={state.status} />
                  {state.status === "done" && state.translatedText ? (
                    <p
                      className={p.styles.join(" ")}
                      style={{ fontFamily: paraFont(p), color: "var(--color-text-body)" }}
                    >
                      <HighlightedText text={state.translatedText} />
                    </p>
                  ) : state.status === "error" ? (
                    <p
                      className={p.styles.join(" ")}
                      style={{ fontFamily: paraFont(p), opacity: 0.4, color: "var(--color-text-body)" }}
                    >
                      {p.text}
                    </p>
                  ) : (
                    <p className={p.styles.join(" ")} style={{ color: "var(--color-text-muted)" }}>
                      {state.status === "translating"
                        ? "Translating\u2026"
                        : state.status === "pending"
                        ? "\u2014"
                        : ""}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
