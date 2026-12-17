"use client";

import React from "react";
import {
  Activity,
  Calculator,
  Calendar,
  Shield,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-react";

export const TABS = [
  { id: "pitch", label: "Pitch & Squad", icon: Shield },
  { id: "rivals", label: "Rival Spy", icon: Trophy },
  { id: "matchday", label: "Live Matchday", icon: Activity },
  { id: "simulator", label: "Transfer Sandbox & RMT", icon: Calculator },
  { id: "fixtures", label: "Fixture Heatmap", icon: Calendar },
  { id: "horizon", label: "Horizon Planner", icon: TrendingUp },
  { id: "market", label: "Price Watch & Pep Roulette", icon: Zap },
] as const;

export type TabId = (typeof TABS)[number]["id"];

interface TabBarProps {
  active: TabId;
  onChange: (id: TabId) => void;
}

export default function TabBar({ active, onChange }: TabBarProps) {
  return (
    <div
      className="border-b"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-base)",
      }}
    >
      <div className="max-w-7xl mx-auto px-4 lg:px-8">
        <div className="flex gap-0 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = active === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onChange(tab.id)}
                className="relative flex items-center gap-2 px-4 py-3.5 text-sm font-medium whitespace-nowrap transition-colors"
                style={{
                  color: isActive ? "var(--text-primary)" : "var(--text-muted)",
                  borderBottom: "2px solid transparent",
                }}
                onMouseEnter={(e) => {
                  if (!isActive)
                    (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)";
                }}
                onMouseLeave={(e) => {
                  if (!isActive)
                    (e.currentTarget as HTMLElement).style.color = "var(--text-muted)";
                }}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
                {isActive && (
                  <span className="tab-active-indicator" style={{ background: "var(--green)" }} />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
