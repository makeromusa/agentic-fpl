import { NextRequest, NextResponse } from "next/server";
import { getFPLBootstrapData } from "@/lib/fpl";
import {
  buildCopilotSystemPrompt,
  fetchUpcomingFixtures,
  queryGemini,
  runTacticalEngine,
} from "@/lib/copilot-engine";
import { buildTeamFixturesMap, fetchRawFixtures } from "@/lib/solver";
import { EnrichedPlayer } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const { prompt, manager, squad } = await req.json();
    const [bootstrap, rawFixtures] = await Promise.all([
      getFPLBootstrapData(),
      fetchRawFixtures(),
    ]);
    const nextEvent = bootstrap.currentEvent + 1;
    const userSquad: EnrichedPlayer[] = squad && squad.length > 0 ? squad : [];
    const teamFixtures = buildTeamFixturesMap(rawFixtures, bootstrap.teams);

    const fixtures = await fetchUpcomingFixtures(nextEvent, bootstrap.teams);
    const systemPrompt = await buildCopilotSystemPrompt({
      manager,
      userSquad,
      bootstrap,
      fixtures,
    });

    const geminiResponse = await queryGemini(
      process.env.GEMINI_API_KEY || "",
      systemPrompt,
      prompt,
      {
        players: bootstrap.players,
        teams: bootstrap.teams,
        teamFixtures,
        currentEvent: bootstrap.currentEvent,
        userSquad,
        manager,
      }
    );
    if (geminiResponse) {
      return NextResponse.json({ success: true, response: geminiResponse, engine: "gemini" });
    }

    const response = runTacticalEngine({
      prompt,
      userSquad,
      bootstrap,
      fixtures,
      manager,
    });

    return NextResponse.json({
      success: true,
      response,
      engine: "tactical-engine",
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
