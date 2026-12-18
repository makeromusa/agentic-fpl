"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, Calendar, CheckCircle2, ChevronRight } from "lucide-react";
import { EnrichedPlayer, FPLPlayer, TransferPlan } from "@/lib/types";
import { formatCost, getPositionLabel } from "@/lib/fpl-utils";

interface HorizonProps {
  plans: TransferPlan[];
  squad?: EnrichedPlayer[];
  onInspectPlayer?: (player: FPLPlayer) => void;
}

export default function HorizonPlanner({ plans, squad = [], onInspectPlayer }: HorizonProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);

  // Build projected squad at each GW step by sequentially applying planned transfers
  const stepSnapshots = useMemo(() => {
    let working = squad.map((p) => ({ ...p }));
    return plans.map((plan) => {
      for (const t of plan.transfers) {
        working = working.map((p) =>
          p.id === t.sell.id
            ? {
                ...t.buy,
                is_starting: p.is_starting,
                is_captain: p.is_captain,
                is_vice_captain: p.is_vice_captain,
                position_index: p.position_index,
              }
            : p
        );
      }
      return {
        plan,
        projectedSquad: working,
      };
    });
  }, [plans, squad]);

  const activeSnapshot = stepSnapshots[selectedIdx] ?? stepSnapshots[0];

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-xl flex flex-col gap-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4 text-sky-700" />
            </span>
            5-Gameweek Horizon &amp; Chip Trajectory
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-1 ml-9">
            Select any future gameweek to inspect planned transfers and your projected XI
          </p>
        </div>
      </div>

      {/* Interactive GW Stepper Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {plans.map((plan, idx) => {
          const isSelected = idx === selectedIdx;
          return (
            <div
              key={plan.gameweek}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedIdx(idx)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setSelectedIdx(idx);
              }}
              className={`text-left bg-[var(--bg-elevated)] border rounded-xl flex flex-col transition-all duration-200 overflow-hidden cursor-pointer ${
                isSelected
                  ? "border-[#37003c] ring-2 ring-[#37003c]/15"
                  : "border-[var(--border-subtle)] hover:border-[var(--border-default)]"
              }`}
            >
              <div className="flex items-center justify-between px-3 pt-3 pb-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black ${
                      isSelected ? "bg-[#37003c] text-white" : "bg-sky-50 text-sky-700"
                    }`}
                  >
                    {plan.gameweek}
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                    GW{plan.gameweek}
                  </span>
                </div>
                {plan.chip_suggested && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 uppercase tracking-wide">
                    {plan.chip_suggested}
                  </span>
                )}
              </div>

              <div className="mx-3 h-px bg-[var(--border-subtle)]" />

              <div className="px-3 py-3 flex-1">
                {plan.transfers.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center py-4 gap-1.5">
                    <div className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    </div>
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      Roll Transfer
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)] leading-snug">
                      Bank free transfer for next week
                    </span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {plan.transfers.map((t, i) => (
                      <div key={i} className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5 text-[11px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectPlayer?.(t.sell);
                              }}
                              className="text-rose-700 hover:underline font-semibold truncate max-w-[65px]"
                            >
                              {t.sell.web_name}
                            </button>
                            <ArrowRight className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspectPlayer?.(t.buy);
                              }}
                              className="text-emerald-700 hover:underline font-bold truncate max-w-[65px]"
                            >
                              {t.buy.web_name}
                            </button>
                          </div>
                          {t.xp_gain !== undefined && (
                            <span className="text-[10px] font-mono text-sky-700 shrink-0 font-semibold">
                              +{t.xp_gain.toFixed(1)} xP
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-[var(--text-muted)] leading-snug line-clamp-2">
                          {t.reason}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mx-3 mb-3 pt-2 border-t border-[var(--border-subtle)] flex justify-between items-center">
                <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wide flex items-center gap-0.5">
                  Proj. Pts <ChevronRight className="w-3 h-3" />
                </span>
                <span className="font-mono text-sm font-black text-emerald-700">
                  {plan.projected_points}
                  <span className="text-[10px] font-medium text-[var(--text-muted)] ml-0.5">
                    pts
                  </span>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected GW Projected Squad Preview */}
      {activeSnapshot && activeSnapshot.projectedSquad.length > 0 && (
        <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              GW{activeSnapshot.plan.gameweek} Projected Squad (Click any player for match log)
            </h4>
            <span className="text-[11px] font-mono font-semibold text-emerald-700">
              Projected Total: {activeSnapshot.plan.projected_points} pts
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {activeSnapshot.projectedSquad.map((p) => (
              <button
                type="button"
                key={p.id}
                onClick={() => onInspectPlayer?.(p)}
                className={`text-left p-2.5 rounded-lg border transition-colors ${
                  p.is_starting
                    ? "bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[#37003c]"
                    : "bg-slate-100/70 border-[var(--border-subtle)] opacity-75 hover:opacity-100"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {p.web_name}
                  </span>
                  <span className="text-[9px] font-mono text-[var(--text-muted)]">
                    {p.is_starting ? getPositionLabel(p.element_type) : "SUB"}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-[var(--text-secondary)] mt-0.5 flex justify-between">
                  <span>{p.team_short}</span>
                  <span>{formatCost(p.now_cost)}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
