import { NextRequest, NextResponse } from "next/server";
import { getFPLBootstrapData, calculateHorizonStrategy } from "@/lib/fpl";
import { buildTemplateSquad, extractTeamId } from "@/lib/fpl-utils";
import { EnrichedPlayer, FPLPick } from "@/lib/types";

const FPL_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
};

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawId = searchParams.get("id");

  if (!rawId || rawId.trim() === "") {
    return NextResponse.json(
      {
        success: false,
        error: "No FPL Team ID provided. Please enter your numeric Team ID.",
      },
      { status: 400 }
    );
  }

  const teamId = extractTeamId(rawId);

  if (!teamId) {
    return NextResponse.json(
      {
        success: false,
        error: `"${rawId}" does not contain a valid numeric Team ID. If you pasted a team name or link, make sure it includes your numeric ID (e.g. 320069 or /entry/320069/).`,
      },
      { status: 400 }
    );
  }

  try {
    const bootstrap = await getFPLBootstrapData();
    const playerMap = new Map<number, (typeof bootstrap.players)[number]>();
    bootstrap.players.forEach((p) => playerMap.set(p.id, p));

    const entryRes = await fetch(`https://fantasy.premierleague.com/api/entry/${teamId}/`, {
      headers: FPL_HEADERS,
      cache: "no-store",
    });

    if (!entryRes.ok) {
      if (entryRes.status === 404) {
        return NextResponse.json(
          {
            success: false,
            error: `Team ID #${teamId} was not found on the official Fantasy Premier League servers. Please double-check your ID for the 2025/26 season (FPL reassigns IDs every season).`,
          },
          { status: 404 }
        );
      }
      return NextResponse.json(
        {
          success: false,
          error: `FPL official server returned status ${entryRes.status}. Please try again in a few moments.`,
        },
        { status: entryRes.status }
      );
    }

    const entryData = await entryRes.json();

    const rawLeagues = entryData.leagues?.classic || [];
    const filteredLeagues = rawLeagues
      .filter((l: any) => {
        const isSystem =
          l.league_type === "s" && (l.short_name === "overall" || l.short_name?.startsWith("s"));
        return !isSystem;
      })
      .sort((a: any, b: any) => {
        const aPrivate = a.admin_entry !== null ? 1 : 0;
        const bPrivate = b.admin_entry !== null ? 1 : 0;
        return bPrivate - aPrivate;
      });

    const managerSummary = {
      id: entryData.id,
      name: entryData.name,
      player_first_name: entryData.player_first_name,
      player_last_name: entryData.player_last_name,
      summary_overall_points: entryData.summary_overall_points ?? 0,
      summary_overall_rank: entryData.summary_overall_rank ?? null,
      last_deadline_bank: entryData.last_deadline_bank ?? 0,
      last_deadline_value: entryData.last_deadline_value ?? 1000,
      current_event: entryData.current_event || bootstrap.currentEvent,
      leagues: filteredLeagues.length > 0 ? filteredLeagues : rawLeagues,
    };

    let picks: FPLPick[] = [];
    const maxSearchEvent = Math.max(entryData.current_event || 0, bootstrap.currentEvent || 0, 8);

    for (let gw = maxSearchEvent; gw >= 1; gw--) {
      try {
        const picksRes = await fetch(
          `https://fantasy.premierleague.com/api/entry/${teamId}/event/${gw}/picks/`,
          { headers: FPL_HEADERS, cache: "no-store" }
        );

        if (picksRes.ok) {
          const picksData = await picksRes.json();
          if (picksData.picks && picksData.picks.length > 0) {
            picks = picksData.picks;
            break;
          }
        }
      } catch (err) {
        console.warn(`Failed fetching picks for GW ${gw}:`, err);
      }
    }

    let squad: EnrichedPlayer[] = [];
    let isPendingFirstDeadline = false;
    let squadNote = "";

    if (picks.length > 0) {
      squad = picks
        .map((pick) => {
          const player = playerMap.get(pick.element);
          if (!player) return null;
          return {
            ...player,
            is_captain: pick.is_captain,
            is_vice_captain: pick.is_vice_captain,
            is_starting: pick.position <= 11,
            position_index: pick.position,
          };
        })
        .filter(Boolean) as EnrichedPlayer[];
    } else {
      isPendingFirstDeadline = true;
      squadNote = `Team #${teamId} is registered on FPL. Official Premier League rules keep squads hidden until the upcoming gameweek deadline. A high-ownership template squad has been loaded for your sandbox and AI strategy analysis.`;
      squad = buildTemplateSquad(bootstrap.players);
    }

    const horizonPlans = calculateHorizonStrategy(bootstrap.currentEvent, squad);

    return NextResponse.json({
      success: true,
      manager: managerSummary,
      squad,
      horizonPlans,
      isPendingFirstDeadline,
      squadNote,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
