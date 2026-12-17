import React from "react";
import { BarChart3, Hash, Trophy, Wallet } from "lucide-react";
import { formatCost } from "@/lib/fpl-utils";

interface ManagerStatsBarProps {
  manager: any;
}

export default function ManagerStatsBar({ manager }: ManagerStatsBarProps) {
  const initials = [manager.player_first_name?.[0], manager.player_last_name?.[0]]
    .filter(Boolean)
    .join("")
    .toUpperCase();

  return (
    <div
      className="border-b px-4 lg:px-8 py-2.5"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-surface)",
      }}
    >
      <div className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-4">
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-mono-num text-sm font-bold"
            style={{
              background: "linear-gradient(135deg, rgba(0,255,135,0.2), rgba(0,212,255,0.1))",
              border: "1px solid rgba(0,255,135,0.25)",
              color: "var(--green)",
            }}
          >
            {initials || "?"}
          </div>
          <div>
            <p className="text-subheading leading-tight" style={{ color: "var(--text-primary)" }}>
              {manager.name}
            </p>
            <p className="text-caption" style={{ color: "var(--text-muted)" }}>
              {manager.player_first_name} {manager.player_last_name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="stat-pill">
            <Trophy className="w-3.5 h-3.5" style={{ color: "var(--amber)" }} />
            <span className="text-label">Points</span>
            <span className="font-mono-num font-semibold text-xs" style={{ color: "var(--green)" }}>
              {manager.summary_overall_points}
            </span>
          </div>

          <div className="stat-pill">
            <BarChart3 className="w-3.5 h-3.5" style={{ color: "#60a5fa" }} />
            <span className="text-label">Rank</span>
            <span
              className="font-mono-num font-semibold text-xs"
              style={{ color: "var(--text-primary)" }}
            >
              #{manager.summary_overall_rank?.toLocaleString()}
            </span>
          </div>

          <div className="stat-pill">
            <Wallet className="w-3.5 h-3.5" style={{ color: "#34d399" }} />
            <span className="text-label">Bank</span>
            <span
              className="font-mono-num font-semibold text-xs"
              style={{ color: "var(--text-primary)" }}
            >
              {formatCost(manager.last_deadline_bank)}
            </span>
          </div>

          <div className="stat-pill">
            <Hash className="w-3.5 h-3.5" style={{ color: "var(--cyan)" }} />
            <span className="text-label">Value</span>
            <span className="font-mono-num font-semibold text-xs" style={{ color: "var(--cyan)" }}>
              {formatCost(manager.last_deadline_value)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
