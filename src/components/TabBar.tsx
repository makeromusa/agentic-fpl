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
  { id: "pitch", label: "Pitch & Squad", group: "Squad", icon: Shield },
  { id: "matchday", label: "Live Matchday", group: "Squad", icon: Activity },
  { id: "simulator", label: "Transfer Sandbox & RMT", group: "Planning", icon: Calculator },
  { id: "horizon", label: "Horizon Planner", group: "Planning", icon: TrendingUp },
  { id: "fixtures", label: "Fixture Heatmap", group: "Market", icon: Calendar },
  { id: "market", label: "Price Watch & Minutes", group: "Market", icon: Zap },
  { id: "rivals", label: "Rival Spy & EO", group: "Competition", icon: Trophy },
] as const;

export type TabId = (typeof TABS)[number]["id"];

interface TabBarProps {
  active: TabId;
  onChange: (id: TabId) => void;
  variant?: "mobile" | "desktop";
}

const GROUPS = ["Squad", "Planning", "Market", "Competition"] as const;

export default function TabBar({ active, onChange, variant }: TabBarProps) {
  const showMobile = !variant || variant === "mobile";
  const showDesktop = !variant || variant === "desktop";

  return (
    <>
      {showMobile && (
        <div
          className="lg:hidden border-b"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <div className="px-4 flex gap-1 overflow-x-auto py-2" style={{ scrollbarWidth: "none" }}>
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = active === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onChange(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? "bg-[#37003c] text-white"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {showDesktop && (
        <aside className="hidden lg:flex flex-col w-52 shrink-0 gap-4 sticky top-20 self-start">
          <nav
            className="card p-3 space-y-4"
            style={{ backgroundColor: "var(--bg-surface)" }}
            aria-label="Dashboard sections"
          >
            {GROUPS.map((group) => {
              const groupTabs = TABS.filter((t) => t.group === group);
              return (
                <div key={group} className="space-y-1">
                  <div className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    {group}
                  </div>
                  <div className="space-y-0.5">
                    {groupTabs.map((tab) => {
                      const Icon = tab.icon;
                      const isActive = active === tab.id;
                      return (
                        <button
                          key={tab.id}
                          onClick={() => onChange(tab.id)}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-left transition-colors ${
                            isActive
                              ? "bg-[#37003c] text-white shadow-sm"
                              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </aside>
      )}
    </>
  );
}
