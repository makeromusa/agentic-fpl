import { NextRequest, NextResponse } from "next/server";
import { getFPLBootstrapData, calculateHorizonStrategy } from "@/lib/fpl";
import { EnrichedPlayer, FPLPick } from "@/lib/types";

// Helper to extract numeric Team ID from any input format (URL, "#123", digits, etc.)
function extractTeamId(input: string): string | null {
  if (!input) return null;
  const str = input.trim();

  // Pattern 1: URL with /entry/12345/
  const urlMatch = str.match(/entry\/(\d+)/i);
  if (urlMatch && urlMatch[1] && urlMatch[1].length >= 1 && urlMatch[1].length <= 10) {
    return urlMatch[1];
  }

  // Pattern 2: Digits extracted from input like "#320069", "ID: 320069", "320 069"
  const digits = str.replace(/\D/g, "");
  if (digits.length >= 1 && digits.length <= 10) {
    return digits;
  }

  return null;
}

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
    const playerMap = new Map<number, any>();
    bootstrap.players.forEach((p) => playerMap.set(p.id, p));

    // 1. Fetch live manager profile with no-store to avoid stale data
    const entryRes = await fetch(`https://fantasy.premierleague.com/api/entry/${teamId}/`, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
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

    // 2. Filter & prioritize private/custom leagues
    const rawLeagues = entryData.leagues?.classic || [];
    const filteredLeagues = rawLeagues
      .filter((l: any) => {
        // Exclude generic massive public leagues
        const isSystem = l.league_type === "s" && (l.short_name === "overall" || l.short_name?.startsWith("s"));
        return !isSystem;
      })
      .sort((a: any, b: any) => {
        // Private mini-leagues first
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

    // 3. Fetch latest active squad picks
    let picks: FPLPick[] = [];
    const maxSearchEvent = Math.max(entryData.current_event || 0, bootstrap.currentEvent || 0, 8);

    // Try target events downwards
    for (let gw = maxSearchEvent; gw >= 1; gw--) {
      try {
        const picksRes = await fetch(
          `https://fantasy.premierleague.com/api/entry/${teamId}/event/${gw}/picks/`,
          {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
            cache: "no-store",
          }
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
      // Manager registered on FPL but no past GW picks published yet (e.g. joined for upcoming GW8)
      isPendingFirstDeadline = true;
      squadNote = `Team #${teamId} is registered on FPL! Official Premier League rules keep squads hidden until the upcoming gameweek deadline. A high-ownership template squad has been loaded for your sandbox and AI strategy analysis.`;

      // Build balanced template 15 squad (2 GKP, 5 DEF, 5 MID, 3 FWD)
      const sortedByOwnership = [...bootstrap.players].sort(
        (a, b) => parseFloat(b.selected_by_percent) - parseFloat(a.selected_by_percent)
      );

      const gkp = sortedByOwnership.filter((p) => p.element_type === 1).slice(0, 2);
      const def = sortedByOwnership.filter((p) => p.element_type === 2).slice(0, 5);
      const mid = sortedByOwnership.filter((p) => p.element_type === 3).slice(0, 5);
      const fwd = sortedByOwnership.filter((p) => p.element_type === 4).slice(0, 3);

      const templatePlayers = [...gkp, ...def, ...mid, ...fwd];
      squad = templatePlayers.map((p, idx) => ({
        ...p,
        is_captain: idx === 12, // e.g. Haaland/top FWD
        is_vice_captain: idx === 7, // top MID
        is_starting: idx < 11,
        position_index: idx + 1,
      }));
    }

    // Compute horizon plans based on latest squad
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
