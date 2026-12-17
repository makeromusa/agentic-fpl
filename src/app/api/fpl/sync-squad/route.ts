import { NextRequest, NextResponse } from "next/server";
import { getFPLBootstrapData, calculateHorizonStrategy } from "@/lib/fpl";
import { buildTeamFixturesMap, fetchRawFixtures, projectPlayerHorizon } from "@/lib/solver";
import { EnrichedPlayer, FPLPlayer } from "@/lib/types";

function matchPlayerByName(players: FPLPlayer[], rawName: string): FPLPlayer | undefined {
  const q = rawName
    .trim()
    .toLowerCase()
    .replace(/\s*\([chva]\)\s*/gi, "")
    .trim();
  if (!q) return undefined;

  return (
    players.find((p) => p.web_name.toLowerCase() === q) ||
    players.find((p) => `${p.first_name} ${p.second_name}`.toLowerCase() === q) ||
    players.find((p) => p.second_name.toLowerCase() === q) ||
    players.find(
      (p) =>
        p.web_name.toLowerCase().includes(q) ||
        q.includes(p.web_name.toLowerCase()) ||
        p.second_name.toLowerCase().includes(q)
    )
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { mode, myTeamJson, imageBase64, mimeType, manager, currentSquad } = body;

    const [bootstrap, rawFixtures] = await Promise.all([
      getFPLBootstrapData(),
      fetchRawFixtures(),
    ]);
    const playerMap = new Map<number, FPLPlayer>();
    bootstrap.players.forEach((p) => playerMap.set(p.id, p));
    const teamFixtures = buildTeamFixturesMap(rawFixtures, bootstrap.teams);

    let syncedSquad: EnrichedPlayer[] = [];
    let bankOverride: number | undefined;
    let valueOverride: number | undefined;
    let ftOverride: number | undefined;

    if (mode === "json") {
      let parsed: any;
      try {
        parsed = typeof myTeamJson === "string" ? JSON.parse(myTeamJson) : myTeamJson;
      } catch {
        return NextResponse.json(
          { success: false, error: "Invalid JSON. Paste the full response from fantasy.premierleague.com/api/my-team/YOUR_ID/." },
          { status: 400 }
        );
      }

      const picks: any[] = parsed?.picks || [];
      if (!Array.isArray(picks) || picks.length === 0) {
        return NextResponse.json(
          { success: false, error: "No 'picks' array found in the pasted JSON." },
          { status: 400 }
        );
      }

      syncedSquad = picks
        .map((pick) => {
          const player = playerMap.get(pick.element);
          if (!player) return null;
          const proj = projectPlayerHorizon(player, teamFixtures, bootstrap.currentEvent, 5);
          return {
            ...player,
            is_captain: Boolean(pick.is_captain),
            is_vice_captain: Boolean(pick.is_vice_captain),
            is_starting: pick.position <= 11,
            position_index: pick.position,
            purchase_price: pick.purchase_price ?? player.now_cost,
            selling_price: pick.selling_price ?? player.now_cost,
            xp_next: proj.xpNext,
            xp_5gw: proj.xp5Gw,
            upcoming_fixtures: proj.upcomingFixtures,
          };
        })
        .filter(Boolean) as EnrichedPlayer[];

      if (parsed?.transfers) {
        if (typeof parsed.transfers.bank === "number") bankOverride = parsed.transfers.bank;
        if (typeof parsed.transfers.value === "number") valueOverride = parsed.transfers.value;
        if (typeof parsed.transfers.limit === "number") ftOverride = parsed.transfers.limit;
      }
    } else if (mode === "screenshot") {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return NextResponse.json(
          { success: false, error: "GEMINI_API_KEY is required for screenshot import." },
          { status: 400 }
        );
      }
      if (!imageBase64) {
        return NextResponse.json(
          { success: false, error: "No image uploaded." },
          { status: 400 }
        );
      }

      const { GoogleGenAI } = await import("@google/genai");
      const ai = new GoogleGenAI({ apiKey });

      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");
      const extractionPrompt = `Extract the Fantasy Premier League squad from this Pick Team screenshot.
Return ONLY valid JSON (no markdown fences) with this exact shape:
{
  "starters": ["Player1", "Player2", ... 11 names],
  "bench": ["SubGK", "Sub1", "Sub2", "Sub3"],
  "captain": "CaptainName",
  "vice_captain": "ViceCaptainName"
}
Use the exact short player names shown under each shirt.`;

      const result = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: [
          {
            role: "user",
            parts: [
              { text: extractionPrompt },
              {
                inlineData: {
                  mimeType: mimeType || "image/png",
                  data: cleanBase64,
                },
              },
            ],
          },
        ],
      });

      const rawText = (result.text || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      let extracted: { starters?: string[]; bench?: string[]; captain?: string; vice_captain?: string };
      try {
        extracted = JSON.parse(rawText);
      } catch {
        return NextResponse.json(
          { success: false, error: "Could not parse players from the screenshot. Try a clearer crop of the pitch + bench." },
          { status: 422 }
        );
      }

      const starters = Array.isArray(extracted.starters) ? extracted.starters : [];
      const bench = Array.isArray(extracted.bench) ? extracted.bench : [];
      const orderedNames = [...starters, ...bench];

      if (orderedNames.length === 0) {
        return NextResponse.json(
          { success: false, error: "No players detected in screenshot." },
          { status: 422 }
        );
      }

      const capMatch = extracted.captain ? matchPlayerByName(bootstrap.players, extracted.captain) : undefined;
      const vcMatch = extracted.vice_captain ? matchPlayerByName(bootstrap.players, extracted.vice_captain) : undefined;

      const existingById = new Map<number, EnrichedPlayer>();
      if (Array.isArray(currentSquad)) {
        currentSquad.forEach((p: EnrichedPlayer) => existingById.set(p.id, p));
      }

      const seenIds = new Set<number>();
      syncedSquad = orderedNames
        .map((name, idx) => {
          const matched = matchPlayerByName(bootstrap.players, name);
          if (!matched || seenIds.has(matched.id)) return null;
          seenIds.add(matched.id);

          const prev = existingById.get(matched.id);
          const proj = projectPlayerHorizon(matched, teamFixtures, bootstrap.currentEvent, 5);
          return {
            ...matched,
            is_captain: capMatch ? matched.id === capMatch.id : idx === 0,
            is_vice_captain: vcMatch ? matched.id === vcMatch.id : idx === 1,
            is_starting: idx < starters.length,
            position_index: idx + 1,
            purchase_price: prev?.purchase_price ?? matched.now_cost,
            selling_price: prev?.selling_price ?? matched.now_cost,
            xp_next: proj.xpNext,
            xp_5gw: proj.xp5Gw,
            upcoming_fixtures: proj.upcomingFixtures,
          };
        })
        .filter(Boolean) as EnrichedPlayer[];
    } else {
      return NextResponse.json({ success: false, error: "Unsupported sync mode." }, { status: 400 });
    }

    if (syncedSquad.length < 11) {
      return NextResponse.json(
        { success: false, error: `Only matched ${syncedSquad.length} players. Need at least 11.` },
        { status: 422 }
      );
    }

    const bank = bankOverride ?? manager?.last_deadline_bank ?? 0;
    const freeTransfers = ftOverride ?? manager?.free_transfers ?? 1;
    const chipsUsed = manager?.chips_used || [];

    const horizonPlans = await calculateHorizonStrategy({
      currentGW: bootstrap.currentEvent,
      squad: syncedSquad,
      allPlayers: bootstrap.players,
      teams: bootstrap.teams,
      bank,
      freeTransfers,
      chipsUsed,
    });

    return NextResponse.json({
      success: true,
      squad: syncedSquad,
      horizonPlans,
      managerUpdates: {
        last_deadline_bank: bank,
        last_deadline_value: valueOverride ?? manager?.last_deadline_value,
        free_transfers: freeTransfers,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Squad sync failed" },
      { status: 500 }
    );
  }
}
