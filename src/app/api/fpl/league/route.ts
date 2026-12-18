import { NextRequest, NextResponse } from "next/server";
import { getFPLBootstrapData } from "@/lib/fpl";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const leagueId = searchParams.get("id");

  if (!leagueId) {
    return NextResponse.json({ success: false, error: "League ID required" }, { status: 400 });
  }

  try {
    const res = await fetch(
      `https://fantasy.premierleague.com/api/leagues-classic/${leagueId}/standings/`,
      {
        headers: { "User-Agent": "Mozilla/5.0" },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { success: false, error: `FPL API error: ${res.status}` },
        { status: res.status }
      );
    }

    const data = await res.json();
    const rawStandings = data.standings?.results || [];

    const playerInfoMap = new Map<number, { web_name: string; team_short: string; element_type: number }>();
    let currentEvent = 15;
    try {
      const bootstrap = await getFPLBootstrapData();
      currentEvent = bootstrap.currentEvent;
      bootstrap.players.forEach((p) =>
        playerInfoMap.set(p.id, {
          web_name: p.web_name,
          team_short: p.team_short || "PL",
          element_type: p.element_type,
        })
      );
    } catch (e) {
      console.warn("Bootstrap load error in league route:", e);
    }

    // Fetch live event points so we can compute live GW scores & league safety score
    const livePtsMap = new Map<number, number>();
    try {
      const liveRes = await fetch(`https://fantasy.premierleague.com/api/event/${currentEvent}/live/`, {
        headers: { "User-Agent": "Mozilla/5.0" },
        cache: "no-store",
      });
      if (liveRes.ok) {
        const liveData = await liveRes.json();
        for (const el of liveData.elements || []) {
          livePtsMap.set(el.id, el.stats?.total_points ?? 0);
        }
      }
    } catch {
      // Non-fatal; fallback to official event_total
    }

    const eoMultiplierSums = new Map<number, number>();
    const eoCaptainCounts = new Map<number, number>();
    const eoOwnerCounts = new Map<number, number>();
    let sampledManagers = 0;
    let liveGwSum = 0;

    const enrichedStandings = await Promise.all(
      rawStandings.map(async (entry: any, index: number) => {
        if (index >= 15) return entry;

        try {
          const picksRes = await fetch(
            `https://fantasy.premierleague.com/api/entry/${entry.entry}/event/${currentEvent}/picks/`,
            { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store" }
          );
          if (picksRes.ok) {
            const picksData = await picksRes.json();
            const picks: any[] = picksData.picks || [];
            const transfersCost = picksData.entry_history?.event_transfers_cost ?? 0;

            let liveGwGross = 0;
            if (picks.length > 0) {
              sampledManagers += 1;
              for (const pick of picks) {
                eoOwnerCounts.set(pick.element, (eoOwnerCounts.get(pick.element) ?? 0) + 1);
                if (pick.multiplier > 0) {
                  eoMultiplierSums.set(
                    pick.element,
                    (eoMultiplierSums.get(pick.element) ?? 0) + pick.multiplier
                  );
                  liveGwGross += (livePtsMap.get(pick.element) ?? 0) * pick.multiplier;
                }
                if (pick.is_captain) {
                  eoCaptainCounts.set(pick.element, (eoCaptainCounts.get(pick.element) ?? 0) + 1);
                }
              }
            }

            const liveGwNet = livePtsMap.size > 0 ? liveGwGross - transfersCost : entry.event_total;
            liveGwSum += liveGwNet;

            const capPick = picks.find((p: any) => p.is_captain);
            const capName = capPick ? playerInfoMap.get(capPick.element)?.web_name || "Unknown" : null;
            const liveTotal =
              livePtsMap.size > 0
                ? (entry.total ?? 0) - (entry.event_total ?? 0) + liveGwNet
                : entry.total;

            return {
              ...entry,
              captain_name: capName,
              active_chip: picksData.active_chip || null,
              transfers_made: picksData.entry_history?.event_transfers ?? null,
              transfers_cost: transfersCost,
              live_gw_points: liveGwNet,
              live_total: liveTotal,
            };
          }
        } catch {
          // Keep raw entry on pick fetch failure
        }
        return entry;
      })
    );

    // Compute live rank among sampled managers
    const sortedForLiveRank = [...enrichedStandings].sort(
      (a, b) => (b.live_total ?? b.total ?? 0) - (a.live_total ?? a.total ?? 0)
    );
    const liveRankByEntry = new Map<number, number>();
    sortedForLiveRank.forEach((e, i) => liveRankByEntry.set(e.entry, i + 1));

    const finalStandings = enrichedStandings.map((e) => ({
      ...e,
      live_rank: liveRankByEntry.get(e.entry) ?? e.rank,
    }));

    const leagueSafetyScore =
      sampledManagers > 0 ? Math.round(liveGwSum / sampledManagers) : null;

    const effectiveOwnership =
      sampledManagers > 0
        ? Array.from(eoMultiplierSums.entries())
            .map(([playerId, multSum]) => {
              const info = playerInfoMap.get(playerId);
              return {
                player_id: playerId,
                web_name: info?.web_name || `#${playerId}`,
                team_short: info?.team_short || "PL",
                eo_percent: Math.round((multSum / sampledManagers) * 100),
                owned_percent: Math.round(((eoOwnerCounts.get(playerId) ?? 0) / sampledManagers) * 100),
                captain_count: eoCaptainCounts.get(playerId) ?? 0,
              };
            })
            .sort((a, b) => b.eo_percent - a.eo_percent)
            .slice(0, 12)
        : [];

    return NextResponse.json({
      success: true,
      current_event: currentEvent,
      league: {
        id: data.league?.id,
        name: data.league?.name,
        created: data.league?.created,
        admin_entry: data.league?.admin_entry,
      },
      standings: finalStandings,
      effective_ownership: effectiveOwnership,
      sampled_managers: sampledManagers,
      league_safety_score: leagueSafetyScore,
      has_next: data.standings?.has_next || false,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
