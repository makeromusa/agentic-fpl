import { NextResponse } from "next/server";
import { getFPLBootstrapData, calculatePricePredictions, calculateRotationRisks } from "@/lib/fpl";
import { buildTeamFixturesMap, fetchRawFixtures, projectPlayerHorizon } from "@/lib/solver";

export async function GET() {
  try {
    const data = await getFPLBootstrapData();
    const rawFixtures = await fetchRawFixtures();
    const teamFixtures = buildTeamFixturesMap(rawFixtures, data.teams);

    const playersWithProjections = data.players.map((player) => {
      const proj = projectPlayerHorizon(player, teamFixtures, data.currentEvent, 5);
      return {
        ...player,
        xp_next: proj.xpNext,
        xp_5gw: proj.xp5Gw,
        upcoming_fixtures: proj.upcomingFixtures,
      };
    });

    const pricePredictions = calculatePricePredictions(data.players);
    const rotationRisks = calculateRotationRisks(data.players, data.currentEvent);

    return NextResponse.json({
      success: true,
      currentEvent: data.currentEvent,
      totalPlayers: data.players.length,
      players: playersWithProjections,
      teams: data.teams,
      pricePredictions,
      rotationRisks,
      lastFetched: data.lastFetched,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
