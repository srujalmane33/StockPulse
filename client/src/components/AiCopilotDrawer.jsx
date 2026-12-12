import { useState } from "react";
import {
  Bot,
  Check,
  Copy,
  Loader2,
  Send,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { askAiCopilot } from "../api/inventoryApi";

const QUICK_PROMPTS = [
  "Compare performance across all stores",
  "Top stockout risks & restock cost",
  "Draft supplier PO email for critical SKUs",
  "Show demand anomalies & viral spikes",
  "Best dead-stock bundles to run today",
  "Summarize ABC-XYZ segments & accuracy",
];

function FormattedMessage({ text }) {
  const lines = String(text || "").split("\n");
  return (
    <div className="space-y-1.5 text-xs leading-relaxed">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />;
        const parts = line.split(/(\*\*[^*]+\*\*)/g);
        return (
          <p key={i} className={line.startsWith("- ") ? "pl-2" : ""}>
            {parts.map((part, j) =>
              part.startsWith("**") && part.endsWith("**") ? (
                <strong key={j} className="font-semibold text-slate-900">
                  {part.slice(2, -2)}
                </strong>
              ) : (
                <span key={j}>{part}</span>
              )
            )}
          </p>
        );
      })}
    </div>
  );
}

export default function AiCopilotDrawer({ open, onClose, activeStoreId }) {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hi! I'm **StockPulse AI Copilot**. Ask me about stockout risks, supplier PO email drafts, IsolationForest anomalies, or dead-stock rescue bundles.",
      mode: "local-ai",
      followups: QUICK_PROMPTS.slice(0, 3),
    },
  ]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);

  if (!open) return null;

  const sendQuestion = async (questionText) => {
    const q = String(questionText || input).trim();
    if (!q || thinking) return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setThinking(true);

    try {
      const res = await askAiCopilot(q, activeStoreId);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.answer,
          mode: res.mode,
          followups: res.suggestedFollowups || [],
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text:
            err?.response?.data?.error ||
            "Could not reach AI Copilot backend. Make sure Express & MongoDB are running.",
        },
      ]);
    } finally {
      setThinking(false);
    }
  };

  const handleCopy = (idx, text) => {
    navigator.clipboard?.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 shadow-lg shadow-indigo-500/30">
              <Bot className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold">StockPulse AI Copilot</h3>
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                  Live Context
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Natural-language inventory &amp; PO assistant
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quick Prompts */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-100 bg-slate-50 px-4 py-2.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendQuestion(prompt)}
              disabled={thinking}
              className="whitespace-nowrap rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex gap-2.5 ${
                msg.role === "user" ? "flex-row-reverse" : ""
              }`}
            >
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                  msg.role === "user"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-indigo-600"
                }`}
              >
                {msg.role === "user" ? (
                  <User className="h-3.5 w-3.5" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
              </div>

              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                  msg.role === "user"
                    ? "bg-indigo-600 text-xs text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                {msg.role === "user" ? (
                  <p>{msg.text}</p>
                ) : (
                  <>
                    <FormattedMessage text={msg.text} />
                    <div className="mt-2 flex items-center justify-between border-t border-slate-200/70 pt-1.5">
                      <span className="text-[10px] text-slate-400">
                        {msg.mode === "gemini"
                          ? "Powered by Gemini"
                          : "Live Inventory Engine"}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(idx, msg.text)}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 hover:text-indigo-600"
                      >
                        {copiedIdx === idx ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </>
                )}

                {msg.followups?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {msg.followups.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => sendQuestion(f)}
                        className="rounded-lg border border-indigo-200 bg-white px-2 py-0.5 text-[10px] font-medium text-indigo-700 hover:bg-indigo-50"
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {thinking && (
            <div className="flex items-start gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-indigo-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              </div>
              <div className="w-56 animate-pulse space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="h-2.5 w-3/4 rounded bg-slate-200" />
                <div className="h-2.5 w-full rounded bg-slate-200" />
                <div className="h-2.5 w-1/2 rounded bg-slate-200" />
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="border-t border-slate-200 bg-white p-3"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about SKUs, PO emails, anomalies..."
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
