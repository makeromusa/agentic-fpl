import React from "react";
import { EnrichedPlayer } from "@/lib/types";
import { formatCost } from "@/lib/fpl-utils";

interface PlayerInspectorProps {
  player: EnrichedPlayer;
  onInspectPlayer?: (player: EnrichedPlayer) => void;
}

function getFdrBadgeClass(difficulty: number): string {
  if (difficulty <= 2) return "bg-emerald-50 text-emerald-700 border-emerald-500/30";
  if (difficulty === 3) return "bg-slate-100 text-slate-700 border-slate-500/30";
  if (difficulty === 4) return "bg-amber-50 text-amber-700 border-amber-500/30";
  return "bg-rose-50 text-rose-700 border-rose-500/30";
}

export default function PlayerInspector({ player, onInspectPlayer }: PlayerInspectorProps) {
  const setPieces: string[] = [];
  if (player.penalties_order === 1) setPieces.push("Penalties");
  if (player.corners_and_indirect_freekicks_order === 1) setPieces.push("Corners");
  if (player.direct_freekicks_order === 1) setPieces.push("Free Kicks");

  const sellPrice = player.selling_price ?? player.now_cost;

  return (
    <div className="card p-4 space-y-3.5" style={{ background: "var(--bg-surface)" }}>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-subheading" style={{ color: "var(--text-primary)" }}>
              {player.first_name} {player.second_name}
            </h3>
            <span className="badge-green font-mono-num">{player.team_short}</span>
            {setPieces.map((role) => (
              <span
                key={role}
                className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/15 text-[#37003c] border border-purple-500/30"
              >
                {role}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-3 mt-1.5 flex-wrap">
            <span className="text-caption">
              xGI/90{" "}
              <strong className="font-mono-num font-semibold text-emerald-700">
                {(player.expected_goal_involvements_per_90 ?? 0).toFixed(2)}
              </strong>
            </span>
            <span style={{ color: "var(--border-default)" }}>·</span>
            <span className="text-caption">
              Mins{" "}
              <strong className="font-mono-num font-semibold" style={{ color: "var(--text-primary)" }}>
                {player.minutes ?? 0}
              </strong>
            </span>
            <span style={{ color: "var(--border-default)" }}>·</span>
            <span className="text-caption">
              Own{" "}
              <strong className="font-mono-num font-semibold" style={{ color: "var(--text-primary)" }}>
                {player.selected_by_percent}%
              </strong>
            </span>
            <span style={{ color: "var(--border-default)" }}>·</span>
            <span className="text-caption">
              Form{" "}
              <strong className="font-mono-num font-semibold" style={{ color: "var(--text-primary)" }}>
                {player.form}
              </strong>
            </span>
          </div>
        </div>

        <div
          className="flex items-center gap-3 rounded-lg px-3 py-2"
          style={{
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-subtle)",
          }}
        >
          <div className="text-right">
            <p className="text-label">Sell / Now</p>
            <p className="font-mono-num font-semibold text-xs" style={{ color: "var(--text-primary)" }}>
              {formatCost(sellPrice)} / {formatCost(player.now_cost)}
            </p>
          </div>
          <div className="w-px h-8" style={{ background: "var(--border-subtle)" }} />
          <div className="text-right">
            <p className="text-label">5-GW xP</p>
            <p className="font-mono-num font-bold text-sm text-sky-700">
              {(player.xp_5gw ?? 0).toFixed(1)}
            </p>
          </div>
          <div className="w-px h-8" style={{ background: "var(--border-subtle)" }} />
          <div className="text-right">
            <p className="text-label">Total Pts</p>
            <p className="font-mono-num font-bold text-sm" style={{ color: "var(--green)" }}>
              {player.total_points}
            </p>
          </div>
        </div>
      </div>

      {player.upcoming_fixtures && player.upcoming_fixtures.length > 0 && (
        <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)] mr-1">
              Next Fixtures:
            </span>
            {player.upcoming_fixtures.slice(0, 5).map((fix, idx) => (
              <span
                key={`${fix.event}-${idx}`}
                className={`text-[10px] font-mono px-2 py-0.5 rounded border ${getFdrBadgeClass(
                  fix.difficulty
                )}`}
              >
                GW{fix.event}: {fix.opponent_short} ({fix.is_home ? "H" : "A"})
              </span>
            ))}
          </div>
          {onInspectPlayer && (
            <button
              type="button"
              onClick={() => onInspectPlayer(player)}
              className="text-xs font-semibold text-[#37003c] hover:underline shrink-0"
            >
              View Match Log &amp; Stats
            </button>
          )}
        </div>
      )}
    </div>
  );
}
