import React from "react";
import { EnrichedPlayer } from "@/lib/types";
import { formatCost } from "@/lib/fpl-utils";

interface PlayerInspectorProps {
  player: EnrichedPlayer;
}

export default function PlayerInspector({ player }: PlayerInspectorProps) {
  return (
    <div className="card p-4" style={{ background: "var(--bg-surface)" }}>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-subheading" style={{ color: "var(--text-primary)" }}>
              {player.first_name} {player.second_name}
            </h3>
            <span className="badge-green font-mono-num">{player.team_short}</span>
          </div>
          <div className="flex items-center gap-3 mt-1.5 flex-wrap">
            <span className="text-caption">
              Form{" "}
              <strong
                className="font-mono-num font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {player.form}
              </strong>
            </span>
            <span style={{ color: "var(--border-default)" }}>·</span>
            <span className="text-caption">
              Ownership{" "}
              <strong
                className="font-mono-num font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {player.selected_by_percent}%
              </strong>
            </span>
            <span style={{ color: "var(--border-default)" }}>·</span>
            <span className="text-caption">
              ICT{" "}
              <strong
                className="font-mono-num font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                {player.ict_index}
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
            <p className="text-label">Cost</p>
            <p
              className="font-mono-num font-semibold text-sm"
              style={{ color: "var(--text-primary)" }}
            >
              {formatCost(player.now_cost)}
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
    </div>
  );
}
