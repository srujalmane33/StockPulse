import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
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
import { EDITORIAL_EASE, TactileButton } from "./MotionPrimitives";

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
                <strong key={j} className="font-semibold text-[#0F172A] dark:text-white">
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
      text: "Hi! I'm **StockPulse AI Copilot**. Ask me about stockout risks, multi-store comparisons, supplier PO email drafts, or dead-stock rescue bundles.",
      mode: "local-ai",
      followups: QUICK_PROMPTS.slice(0, 3),
    },
  ]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);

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
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-end justify-end bg-[#0F172A]/40 backdrop-blur-sm dark:bg-black/60 sm:items-stretch"
            onClick={onClose}
          >
            <motion.div
              initial={{ x: "100%", opacity: 0.8 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "100%", opacity: 0.8 }}
              transition={{ duration: 0.26, ease: EDITORIAL_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-[88vh] w-full flex-col rounded-t-2xl border-t border-[#E2E8F0] bg-white shadow-2xl dark:border-[#1E293B] dark:bg-[#0F172A] sm:h-full sm:max-w-md sm:rounded-none sm:border-t-0 sm:border-l"
            >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-blueprint-grid px-5 py-4 dark:border-[#1E293B]">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F172A] text-white dark:bg-slate-800">
                  <Bot className="h-4 w-4 text-[#0D9488] dark:text-teal-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                      StockPulse AI Copilot
                    </h3>
                    <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-[#0D9488] dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-300">
                      Live Context
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    Natural-language inventory &amp; PO assistant
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-1.5 overflow-x-auto border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 dark:border-[#1E293B] dark:bg-[#090D16]">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendQuestion(prompt)}
                  disabled={thinking}
                  className="whitespace-nowrap rounded-full border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475569] transition hover:border-[#0D9488] hover:text-[#0F172A] disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-300 dark:hover:border-teal-400 dark:hover:text-white"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {messages.map((msg, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                  className={`flex gap-2.5 ${
                    msg.role === "user" ? "flex-row-reverse" : ""
                  }`}
                >
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                      msg.role === "user"
                        ? "bg-[#0F172A] text-white dark:bg-teal-500 dark:text-[#090D16]"
                        : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#0D9488] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-teal-400"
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
                        ? "bg-[#0F172A] text-xs text-white dark:bg-teal-500 dark:text-[#090D16]"
                        : "border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-slate-300"
                    }`}
                  >
                    {msg.role === "user" ? (
                      <p>{msg.text}</p>
                    ) : (
                      <>
                        <FormattedMessage text={msg.text} />
                        <div className="mt-2 flex items-center justify-between border-t border-[#E2E8F0] pt-1.5 dark:border-[#1E293B]">
                          <span className="text-[10px] text-[#94A3B8] dark:text-slate-500">
                            {msg.mode === "gemini"
                              ? "Powered by Gemini"
                              : "Live Inventory Engine"}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(idx, msg.text)}
                            className="inline-flex items-center gap-1 text-[10px] font-medium text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                          >
                            {copiedIdx === idx ? (
                              <>
                                <Check className="h-3 w-3 text-[#0D9488] dark:text-teal-400" />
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
                            className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-0.5 text-[10px] font-medium text-[#0F172A] hover:border-[#0D9488] hover:text-[#0D9488] dark:border-[#1E293B] dark:bg-[#0F172A] dark:text-slate-200 dark:hover:border-teal-400 dark:hover:text-teal-300"
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}

              {thinking && (
                <div className="flex items-start gap-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#0D9488] dark:border-[#1E293B] dark:bg-[#090D16] dark:text-teal-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  </div>
                  <div className="w-56 space-y-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#1E293B] dark:bg-[#090D16]">
                    <div className="h-2.5 w-3/4 rounded animate-shimmer" />
                    <div className="h-2.5 w-full rounded animate-shimmer" />
                    <div className="h-2.5 w-1/2 rounded animate-shimmer" />
                  </div>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion(input);
              }}
              className="border-t border-[#E2E8F0] bg-white p-3 dark:border-[#1E293B] dark:bg-[#0F172A]"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask about SKUs, PO emails, anomalies..."
                  className="flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs text-[#0F172A] focus:border-[#0F172A] focus:bg-white focus:outline-none dark:border-[#1E293B] dark:bg-[#090D16] dark:text-white dark:focus:border-teal-400 dark:focus:bg-[#090D16]"
                />
                <TactileButton
                  type="submit"
                  disabled={!input.trim() || thinking}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F172A] text-white transition hover:bg-[#1E293B] disabled:opacity-50 dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400"
                >
                  <Send className="h-4 w-4" />
                </TactileButton>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
