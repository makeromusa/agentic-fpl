"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Loader2, RotateCcw, Send, Sparkles, User, Zap } from "lucide-react";
import { EnrichedPlayer } from "@/lib/types";

interface ChatProps {
  squad: EnrichedPlayer[];
  manager: any;
  onInspectPlayer?: (player: EnrichedPlayer) => void;
}

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  powered_by?: string;
}

function renderInlineWithPlayers(
  text: string,
  playerLookup: Map<string, EnrichedPlayer>,
  playerPattern: RegExp | null,
  onInspectPlayer?: (player: EnrichedPlayer) => void
) {
  const boldParts = text.split(/(\*\*[^*]+\*\*)/);
  return boldParts.map((part, i) => {
    const isBold = part.startsWith("**") && part.endsWith("**");
    const inner = isBold ? part.slice(2, -2) : part;

    if (!playerPattern || !onInspectPlayer) {
      return isBold ? (
        <strong key={i} className="text-[var(--text-primary)] font-semibold">
          {inner}
        </strong>
      ) : (
        <span key={i}>{inner}</span>
      );
    }

    const tokens = inner.split(playerPattern);
    const rendered = tokens.map((tok, j) => {
      const matched = playerLookup.get(tok.toLowerCase());
      if (matched) {
        return (
          <button
            type="button"
            key={`${i}-${j}`}
            onClick={() => onInspectPlayer(matched)}
            className="text-emerald-700 hover:underline font-semibold inline"
            title={`Inspect ${matched.web_name}`}
          >
            {tok}
          </button>
        );
      }
      return <span key={`${i}-${j}`}>{tok}</span>;
    });

    return isBold ? (
      <strong key={i} className="text-[var(--text-primary)] font-semibold">
        {rendered}
      </strong>
    ) : (
      <React.Fragment key={i}>{rendered}</React.Fragment>
    );
  });
}

function renderMarkdown(
  text: string,
  playerLookup: Map<string, EnrichedPlayer>,
  playerPattern: RegExp | null,
  onInspectPlayer?: (player: EnrichedPlayer) => void
) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (line.startsWith("### ") || line.startsWith("## ")) {
          const heading = line.replace(/^#{2,3}\s+/, "");
          return (
            <div key={idx} className="text-xs font-bold text-emerald-700 pt-1">
              {renderInlineWithPlayers(heading, playerLookup, playerPattern, onInspectPlayer)}
            </div>
          );
        }

        if (line.startsWith("* ") || line.startsWith("- ")) {
          const content = line.slice(2);
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-emerald-700 mt-0.5 text-[10px]">•</span>
              <span className="flex-1">
                {renderInlineWithPlayers(content, playerLookup, playerPattern, onInspectPlayer)}
              </span>
            </div>
          );
        }

        return (
          <div key={idx}>
            {renderInlineWithPlayers(line, playerLookup, playerPattern, onInspectPlayer)}
          </div>
        );
      })}
    </div>
  );
}

export default function CopilotChat({ squad, manager, onInspectPlayer }: ChatProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const managerName = manager?.player_first_name || manager?.name || "Manager";
  const storageKey = manager?.id ? `agentic_fpl_chat_${manager.id}` : null;

  const defaultGreeting = useMemo<ChatMessage>(
    () => ({
      role: "assistant",
      text: manager?.id
        ? `Welcome back, ${managerName}! Your squad is loaded and I can see all 15 players. Ask me about captaincy, transfers, chip timing, or any FPL question.`
        : `Hello ${managerName}! I'm your FPL AI Copilot. Ask me anything about your squad, transfers, captaincy, chips, or FPL strategy.`,
    }),
    [manager?.id, managerName]
  );

  const [messages, setMessages] = useState<ChatMessage[]>([defaultGreeting]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  // Restore saved chat history per manager
  useEffect(() => {
    if (!storageKey) {
      setMessages([defaultGreeting]);
      return;
    }
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }
    setMessages([defaultGreeting]);
  }, [storageKey, defaultGreeting]);

  // Persist chat history per manager
  useEffect(() => {
    if (!storageKey || messages.length === 0) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-20)));
    } catch {
      // Ignore quota errors
    }
  }, [storageKey, messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const { playerLookup, playerPattern } = useMemo(() => {
    const map = new Map<string, EnrichedPlayer>();
    const names: string[] = [];
    for (const p of squad) {
      if (p.web_name && p.web_name.length >= 3) {
        map.set(p.web_name.toLowerCase(), p);
        names.push(p.web_name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      }
    }
    const pattern =
      names.length > 0
        ? new RegExp(`\\b(${names.sort((a, b) => b.length - a.length).join("|")})\\b`, "gi")
        : null;
    return { playerLookup: map, playerPattern: pattern };
  }, [squad]);

  const quickPrompts = useMemo(() => {
    if (!squad || squad.length === 0) {
      return [
        "Who is the best captain for next GW?",
        "Find top differentials under £7.0m",
        "Which teams have the best 5-GW fixtures?",
        "When should I deploy my Wildcard?",
      ];
    }

    const prompts: string[] = [];
    const flagged = squad.find(
      (p) =>
        p.status !== "a" ||
        (p.chance_of_playing_next_round !== null && p.chance_of_playing_next_round < 100)
    );
    const attackers = [...squad]
      .filter((p) => p.element_type >= 3 && p.status === "a")
      .sort(
        (a, b) => (b.xp_next ?? parseFloat(b.form || "0")) - (a.xp_next ?? parseFloat(a.form || "0"))
      );

    if (attackers.length >= 2) {
      prompts.push(`Captain ${attackers[0].web_name} or ${attackers[1].web_name} next GW?`);
    } else {
      prompts.push("Who should I captain for next GW?");
    }

    if (flagged) {
      prompts.push(`Latest injury news on ${flagged.web_name} - sell or hold?`);
    }

    const bankStr = ((manager?.last_deadline_bank ?? 0) / 10).toFixed(1);
    const ft = manager?.free_transfers ?? 1;
    prompts.push(`Best upgrade with ${ft} FT and £${bankStr}m in bank?`);

    const lowestXp = [...squad]
      .filter((p) => p.element_type !== 1)
      .sort((a, b) => (a.xp_5gw ?? 0) - (b.xp_5gw ?? 0))[0];
    if (lowestXp && (!flagged || lowestXp.id !== flagged.id)) {
      prompts.push(`Who should replace ${lowestXp.web_name} over the next 5 GWs?`);
    }

    prompts.push("Who are the biggest threats in my mini-league?");
    return prompts.slice(0, 4);
  }, [squad, manager?.last_deadline_bank, manager?.free_transfers]);

  const handleClearChat = () => {
    setMessages([defaultGreeting]);
    if (storageKey) {
      localStorage.removeItem(storageKey);
    }
  };

  const handleSend = async (textToSend?: string) => {
    const text = textToSend || input.trim();
    if (!text || loading) return;

    const newMessages: ChatMessage[] = [...messages, { role: "user", text }];
    setMessages(newMessages);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: text, manager, squad }),
      });
      const data = await res.json();
      if (data.success) {
        setMessages([
          ...newMessages,
          { role: "assistant", text: data.response, powered_by: data.engine },
        ]);
      } else {
        setMessages([
          ...newMessages,
          { role: "assistant", text: "Sorry, I encountered an error. Please try again." },
        ]);
      }
    } catch {
      setMessages([
        ...newMessages,
        { role: "assistant", text: "Network error. Check your connection and try again." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl flex flex-col overflow-hidden shadow-xl"
      style={{ height: "620px" }}
    >
      <div className="flex items-center gap-3 px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
        <div className="w-9 h-9 rounded-xl bg-[#37003c] flex items-center justify-center shrink-0">
          <Bot className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            AI Copilot
            <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-600/20 px-2 py-0.5 rounded-full font-medium">
              <span className="w-1.5 h-1.5 bg-emerald-600 rounded-full animate-pulse" />
              ONLINE
            </span>
          </h3>
          <p className="text-[11px] text-[var(--text-muted)] truncate">
            7-Factor Tactical Engine · Live FPL Data
          </p>
        </div>
        {messages.length > 1 && (
          <button
            type="button"
            onClick={handleClearChat}
            title="Clear chat history"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] border border-transparent hover:border-[var(--border-subtle)]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
        <div className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-600/25 flex items-center gap-1 font-mono">
          <Zap className="w-3 h-3 text-emerald-700" /> Active
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex gap-2.5 ${m.role === "user" ? "justify-end" : "justify-start"}`}
          >
            {m.role === "assistant" && (
              <div className="w-7 h-7 rounded-full bg-[#37003c] flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-3.5 h-3.5 text-white" />
              </div>
            )}
            <div
              className={`text-[13px] leading-relaxed max-w-[85%] rounded-2xl px-4 py-3 ${
                m.role === "user"
                  ? "bg-[#37003c] text-white font-medium rounded-br-sm"
                  : "bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] rounded-bl-sm"
              }`}
            >
              {m.role === "assistant"
                ? renderMarkdown(m.text, playerLookup, playerPattern, onInspectPlayer)
                : m.text}
            </div>
            {m.role === "user" && (
              <div className="w-7 h-7 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex gap-2.5 justify-start">
            <div className="w-7 h-7 rounded-full bg-[#37003c] flex items-center justify-center shrink-0">
              <Bot className="w-3.5 h-3.5 text-white" />
            </div>
            <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
              <span className="text-[12px] text-[var(--text-muted)]">Analyzing...</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="px-4 pb-2 flex flex-wrap gap-1.5">
        {quickPrompts.map((q, i) => (
          <button
            key={i}
            onClick={() => setInput(q)}
            className="text-[11px] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2.5 py-1 rounded-full border border-[var(--border-subtle)] hover:border-[var(--border-default)] transition-all flex items-center gap-1"
          >
            <Sparkles className="w-2.5 h-2.5 text-sky-700" /> {q}
          </button>
        ))}
      </div>

      <div className="px-4 pb-4 pt-2 border-t border-[var(--border-subtle)]">
        <div className="flex gap-2 items-end">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask me anything about FPL..."
            className="flex-1 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus:border-[var(--border-focus)] rounded-xl px-3.5 py-2.5 text-[13px] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none resize-none transition-colors"
            style={{ minHeight: "40px", maxHeight: "100px" }}
          />
          <button
            onClick={() => handleSend()}
            disabled={loading || !input.trim()}
            className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[10px] text-[var(--text-muted)] mt-1.5 text-center">
          Enter to send · Shift+Enter for new line
        </p>
      </div>
    </div>
  );
}
