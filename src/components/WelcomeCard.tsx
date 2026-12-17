"use client";

import React from "react";
import {
  Activity,
  Bot,
  Calendar,
  ChevronRight,
  Shield,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";

interface WelcomeCardProps {
  onExampleLoad: () => void;
}

const FEATURE_HIGHLIGHTS = [
  {
    icon: Shield,
    color: "var(--green)",
    bg: "rgba(0,255,135,0.08)",
    border: "rgba(0,255,135,0.15)",
    title: "Pitch & Squad Analysis",
    desc: "Visual squad layout with per-player stats, form, and injury status.",
  },
  {
    icon: Users,
    color: "var(--cyan)",
    bg: "rgba(0,212,255,0.08)",
    border: "rgba(0,212,255,0.15)",
    title: "Rival Spy",
    desc: "Track mini-league rivals, captain picks, and differentials at a glance.",
  },
  {
    icon: Calendar,
    color: "var(--amber)",
    bg: "rgba(251,191,36,0.08)",
    border: "rgba(251,191,36,0.15)",
    title: "5-GW Horizon Planner",
    desc: "AI-generated transfer plans optimised over the next 5 gameweeks.",
  },
  {
    icon: TrendingUp,
    color: "#a78bfa",
    bg: "rgba(167,139,250,0.08)",
    border: "rgba(167,139,250,0.15)",
    title: "Price Watch & Pep Roulette",
    desc: "Predicted price rises and rotation risk index for key assets.",
  },
  {
    icon: Bot,
    color: "var(--cyan)",
    bg: "rgba(0,212,255,0.08)",
    border: "rgba(0,212,255,0.15)",
    title: "AI Copilot",
    desc: "Conversational Gemini-powered assistant that knows your squad inside-out.",
  },
];

export default function WelcomeCard({ onExampleLoad }: WelcomeCardProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7">
        <div
          className="card p-8 flex flex-col items-center text-center gap-6"
          style={{ background: "var(--bg-surface)" }}
        >
          <div className="relative">
            <div
              className="w-20 h-20 rounded-2xl flex items-center justify-center glow-green"
              style={{
                background:
                  "linear-gradient(135deg, rgba(0,255,135,0.12), rgba(0,212,255,0.08))",
                border: "1px solid rgba(0,255,135,0.2)",
              }}
            >
              <Sparkles className="w-9 h-9" style={{ color: "var(--green)" }} />
            </div>
            <div
              className="absolute -bottom-2 -right-2 w-8 h-8 rounded-xl flex items-center justify-center"
              style={{
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-default)",
              }}
            >
              <Zap className="w-4 h-4" style={{ color: "var(--amber)" }} />
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-heading" style={{ color: "var(--text-primary)" }}>
              Welcome to <span className="text-gradient-green">Agentic FPL</span>
            </h2>
            <p className="text-body max-w-sm mx-auto" style={{ color: "var(--text-secondary)" }}>
              Your AI-powered squad intelligence platform. Enter your FPL Team ID above to unlock
              personalised analysis, transfer recommendations and rival intelligence.
            </p>
          </div>

          <div
            className="w-full rounded-xl p-4 text-left space-y-3"
            style={{
              background: "var(--bg-elevated)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <p className="text-label" style={{ color: "var(--text-muted)" }}>
              How to find your Team ID
            </p>
            {[
              {
                step: "1",
                text: (
                  <>
                    Visit{" "}
                    <span className="font-mono-num" style={{ color: "var(--cyan)" }}>
                      fantasy.premierleague.com
                    </span>{" "}
                    and sign in
                  </>
                ),
              },
              {
                step: "2",
                text: 'Click on "My Team" or "Points" in the navigation',
              },
              {
                step: "3",
                text: (
                  <>
                    Check the URL, it will contain{" "}
                    <span
                      className="font-mono-num px-1.5 py-0.5 rounded"
                      style={{
                        background: "rgba(0,255,135,0.08)",
                        color: "var(--green)",
                        border: "1px solid rgba(0,255,135,0.15)",
                        fontSize: "0.75rem",
                      }}
                    >
                      /entry/123456/
                    </span>
                  </>
                ),
              },
              {
                step: "4",
                text: "Copy the number and paste it into the Team ID field above",
              },
            ].map(({ step, text }) => (
              <div key={step} className="flex items-start gap-3">
                <div
                  className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 font-mono-num"
                  style={{
                    background: "rgba(0,255,135,0.1)",
                    border: "1px solid rgba(0,255,135,0.2)",
                    color: "var(--green)",
                    fontSize: "0.6875rem",
                    fontWeight: 700,
                  }}
                >
                  {step}
                </div>
                <p className="text-caption" style={{ color: "var(--text-secondary)" }}>
                  {text}
                </p>
              </div>
            ))}
          </div>

          <button
            onClick={onExampleLoad}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
            style={{
              background: "rgba(0,255,135,0.08)",
              border: "1px solid rgba(0,255,135,0.2)",
              color: "var(--green)",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = "rgba(0,255,135,0.14)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = "rgba(0,255,135,0.08)";
            }}
          >
            <Activity className="w-4 h-4" />
            Load example manager
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="lg:col-span-5 flex flex-col gap-4">
        {FEATURE_HIGHLIGHTS.map(({ icon: Icon, color, bg, border, title, desc }) => (
          <div
            key={title}
            className="card p-4 flex items-start gap-3"
            style={{ background: "var(--bg-surface)" }}
          >
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: bg, border: `1px solid ${border}` }}
            >
              <Icon className="w-4 h-4" style={{ color }} />
            </div>
            <div>
              <p className="text-subheading" style={{ color: "var(--text-primary)" }}>
                {title}
              </p>
              <p className="text-caption mt-0.5" style={{ color: "var(--text-secondary)" }}>
                {desc}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
