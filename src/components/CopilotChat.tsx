'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Bot, Send, Sparkles, User, Loader2, Zap } from 'lucide-react';
import { EnrichedPlayer } from '@/lib/types';

interface ChatProps {
  squad: EnrichedPlayer[];
  manager: any;
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="text-[var(--text-primary)] font-semibold">{part.slice(2, -2)}</strong>;
    }
    return <span key={i}>{part}</span>;
  });
}

function renderMarkdown(text: string) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;

        if (line.startsWith('### ') || line.startsWith('## ')) {
          const heading = line.replace(/^#{2,3}\s+/, '');
          return (
            <div key={idx} className="text-xs font-bold text-emerald-700 pt-1">
              {renderInlineBold(heading)}
            </div>
          );
        }

        if (line.startsWith('* ') || line.startsWith('- ')) {
          const content = line.slice(2);
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-emerald-700 mt-0.5 text-[10px]">•</span>
              <span className="flex-1">{renderInlineBold(content)}</span>
            </div>
          );
        }

        return <div key={idx}>{renderInlineBold(line)}</div>;
      })}
    </div>
  );
}

export default function CopilotChat({ squad, manager }: ChatProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const managerName = manager?.player_first_name || manager?.name || 'Manager';

  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; text: string; powered_by?: string }[]>([
    {
      role: 'assistant',
      text: `Hello ${managerName}! I'm your FPL AI Copilot. Ask me anything about your squad, transfers, captaincy, chips, differentials, or any FPL strategy question.`,
    },
  ]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (manager?.player_first_name || manager?.name) {
      setMessages([
        {
          role: 'assistant',
          text: `Welcome back, ${manager.player_first_name || manager.name}! Your squad is loaded and I can see all 15 players. Ask me about captaincy, transfers, chip timing, or any FPL question.`,
        },
      ]);
    }
  }, [manager?.id, manager?.name]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const quickPrompts = useMemo(() => {
    if (!squad || squad.length === 0) {
      return [
        'Who is the best captain for next GW?',
        'Find top differentials under £7.0m',
        'Which teams have the best 5-GW fixtures?',
        'When should I deploy my Wildcard?',
      ];
    }

    const prompts: string[] = [];
    const flagged = squad.find(
      (p) => p.status !== 'a' || (p.chance_of_playing_next_round !== null && p.chance_of_playing_next_round < 100)
    );
    const attackers = [...squad]
      .filter((p) => p.element_type >= 3 && p.status === 'a')
      .sort((a, b) => (b.xp_next ?? parseFloat(b.form || '0')) - (a.xp_next ?? parseFloat(a.form || '0')));

    if (attackers.length >= 2) {
      prompts.push(`Captain ${attackers[0].web_name} or ${attackers[1].web_name} next GW?`);
    } else {
      prompts.push('Who should I captain for next GW?');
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

    prompts.push('Who are the biggest threats in my mini-league?');
    return prompts.slice(0, 4);
  }, [squad, manager?.last_deadline_bank, manager?.free_transfers]);

  const handleSend = async (textToSend?: string) => {
    const text = textToSend || input.trim();
    if (!text || loading) return;
    setInput('');

    const newMessages = [...messages, { role: 'user' as const, text }];
    setMessages(newMessages);
    setLoading(true);

    try {
      const res = await fetch('/api/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: text, manager, squad }),
      });
      const data = await res.json();
      if (data.success) {
        setMessages([...newMessages, { role: 'assistant', text: data.response, powered_by: data.powered_by }]);
      } else {
        setMessages([...newMessages, { role: 'assistant', text: 'Sorry, I encountered an error. Please try again.' }]);
      }
    } catch {
      setMessages([...newMessages, { role: 'assistant', text: 'Network error. Check your connection and try again.' }]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl flex flex-col overflow-hidden shadow-xl" style={{ height: '620px' }}>
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
        <div className="w-9 h-9 rounded-xl bg-[#37003c] flex items-center justify-center shrink-0">
          <Bot className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            AI Copilot
            <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-600/20 px-2 py-0.5 rounded-full font-medium">
              <span className="w-1.5 h-1.5 bg-[#00ff87] rounded-full animate-pulse"></span>
              ONLINE
            </span>
          </h3>
          <p className="text-[11px] text-[var(--text-muted)] truncate">7-Factor Tactical Engine · Live FPL Data</p>
        </div>
        <div className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-600/25 flex items-center gap-1 font-mono">
          <Zap className="w-3 h-3 text-emerald-700" /> Active
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex gap-2.5 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {m.role === 'assistant' && (
              <div className="w-7 h-7 rounded-full bg-[#37003c] flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-3.5 h-3.5 text-white" />
              </div>
            )}
            <div className={`text-[13px] leading-relaxed max-w-[85%] rounded-2xl px-4 py-3 ${
              m.role === 'user'
                ? 'bg-[#37003c] text-white font-medium rounded-br-sm'
                : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] rounded-bl-sm'
            }`}>
              {m.role === 'assistant' ? renderMarkdown(m.text) : m.text}
            </div>
            {m.role === 'user' && (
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

      {/* Quick Prompts */}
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

      {/* Input */}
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
            style={{ minHeight: '40px', maxHeight: '100px' }}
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
        <p className="text-[10px] text-[var(--text-muted)] mt-1.5 text-center">Enter to send · Shift+Enter for new line</p>
      </div>
    </div>
  );
}
