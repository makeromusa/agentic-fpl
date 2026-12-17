import { NextRequest, NextResponse } from "next/server";
import { getFPLBootstrapData } from "@/lib/fpl";
import { buildTeamFixturesMap, fetchRawFixtures, projectPlayerHorizon } from "@/lib/solver";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const idParam = searchParams.get("id");
  const playerId = Number(idParam);

  if (!idParam || Number.isNaN(playerId)) {
    return NextResponse.json({ success: false, error: "Valid player id required" }, { status: 400 });
  }

  try {
    const [bootstrap, rawFixtures, summaryRes] = await Promise.all([
      getFPLBootstrapData(),
      fetchRawFixtures(),
      fetch(`https://fantasy.premierleague.com/api/element-summary/${playerId}/`, {
        headers: { "User-Agent": "Mozilla/5.0" },
        cache: "no-store",
      }),
    ]);

    const player = bootstrap.players.find((p) => p.id === playerId);
    if (!player) {
      return NextResponse.json({ success: false, error: "Player not found" }, { status: 404 });
    }

    const teamShortById = new Map<number, string>();
    bootstrap.teams.forEach((t) => teamShortById.set(t.id, t.short_name));

    const teamFixtures = buildTeamFixturesMap(rawFixtures, bootstrap.teams);
    const proj = projectPlayerHorizon(player, teamFixtures, bootstrap.currentEvent, 6);

    let history: any[] = [];
    if (summaryRes.ok) {
      const summaryData = await summaryRes.json();
      history = (summaryData.history || [])
        .slice(-8)
        .reverse()
        .map((h: any) => ({
          round: h.round,
          opponent_short: teamShortById.get(h.opponent_team) || "OPP",
          was_home: Boolean(h.was_home),
          total_points: h.total_points ?? 0,
          minutes: h.minutes ?? 0,
          goals_scored: h.goals_scored ?? 0,
          assists: h.assists ?? 0,
          clean_sheets: h.clean_sheets ?? 0,
          bonus: h.bonus ?? 0,
          bps: h.bps ?? 0,
          expected_goals: Number(h.expected_goals) || 0,
          expected_assists: Number(h.expected_assists) || 0,
          expected_goal_involvements: Number(h.expected_goal_involvements) || 0,
          value: h.value ?? player.now_cost,
        }));
    }

    return NextResponse.json({
      success: true,
      player: {
        ...player,
        xp_next: proj.xpNext,
        xp_5gw: proj.xp5Gw,
        upcoming_fixtures: proj.upcomingFixtures,
      },
      history,
      per_gw_projection: proj.perGw,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
