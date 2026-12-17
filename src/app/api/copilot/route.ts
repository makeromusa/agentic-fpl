import { NextRequest, NextResponse } from "next/server";
import { getFPLBootstrapData } from "@/lib/fpl";
import {
  buildCopilotSystemPrompt,
  fetchUpcomingFixtures,
  queryGemini,
  runTacticalEngine,
} from "@/lib/copilot-engine";
import { EnrichedPlayer } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const { prompt, manager, squad } = await req.json();
    const bootstrap = await getFPLBootstrapData();
    const nextEvent = bootstrap.currentEvent + 1;
    const userSquad: EnrichedPlayer[] = squad && squad.length > 0 ? squad : [];

    const fixtures = await fetchUpcomingFixtures(nextEvent, bootstrap.teams);
    const systemPrompt = await buildCopilotSystemPrompt({
      manager,
      userSquad,
      bootstrap,
      fixtures,
    });

    const geminiResponse = await queryGemini(process.env.GEMINI_API_KEY || "", systemPrompt, prompt);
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
