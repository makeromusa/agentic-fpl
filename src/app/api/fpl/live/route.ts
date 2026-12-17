import { NextRequest, NextResponse } from "next/server";
import { getFPLBootstrapData } from "@/lib/fpl";

interface LiveElementOutput {
  total_points: number;
  provisional_bonus: number;
  minutes: number;
  bps: number;
  bonus: number;
  goals_scored: number;
  assists: number;
  clean_sheets: number;
}

/**
 * Computes official FPL provisional bonus (+3, +2, +1 with ties) for a fixture's players.
 */
function computeFixtureBonus(players: { id: number; bps: number; minutes: number }[]): Map<number, number> {
  const result = new Map<number, number>();
  const active = players
    .filter((p) => p.minutes > 0 && p.bps > 0)
    .sort((a, b) => b.bps - a.bps);

  if (active.length === 0) return result;

  const bonusValues = [3, 2, 1];
  let idx = 0;
  let bonusCursor = 0;

  while (idx < active.length && bonusCursor < 3) {
    const currentBps = active[idx].bps;
    const tied: number[] = [];
    while (idx < active.length && active[idx].bps === currentBps) {
      tied.push(active[idx].id);
      idx++;
    }

    const award = bonusValues[bonusCursor];
    for (const id of tied) {
      result.set(id, award);
    }
    bonusCursor += tied.length;
  }

  return result;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const eventParam = searchParams.get("event");

  try {
    const bootstrap = await getFPLBootstrapData();
    const gw = eventParam ? Number(eventParam) : bootstrap.currentEvent;

    const [liveRes, fixturesRes] = await Promise.all([
      fetch(`https://fantasy.premierleague.com/api/event/${gw}/live/`, {
        headers: { "User-Agent": "Mozilla/5.0" },
        cache: "no-store",
      }),
      fetch(`https://fantasy.premierleague.com/api/fixtures/?event=${gw}`, {
        headers: { "User-Agent": "Mozilla/5.0" },
        cache: "no-store",
      }).catch(() => null),
    ]);

    if (!liveRes.ok) {
      return NextResponse.json(
        { success: false, error: `FPL live feed returned ${liveRes.status}` },
        { status: liveRes.status }
      );
    }

    const liveData = await liveRes.json();
    const fixturesData = fixturesRes && fixturesRes.ok ? await fixturesRes.json() : [];

    const playerTeamMap = new Map<number, number>();
    bootstrap.players.forEach((p) => playerTeamMap.set(p.id, p.team));

    // Group live elements by fixture via team ID
    const fixtureByTeam = new Map<number, number>();
    const fixtureStarted = new Map<number, boolean>();
    for (const f of fixturesData) {
      fixtureByTeam.set(f.team_h, f.id);
      fixtureByTeam.set(f.team_a, f.id);
      fixtureStarted.set(f.id, Boolean(f.started));
    }

    const elementsByFixture = new Map<number, { id: number; bps: number; minutes: number; bonus: number }[]>();
    for (const el of liveData.elements || []) {
      const teamId = playerTeamMap.get(el.id);
      const fixId = teamId ? fixtureByTeam.get(teamId) : undefined;
      if (fixId) {
        const list = elementsByFixture.get(fixId) ?? [];
        list.push({
          id: el.id,
          bps: el.stats?.bps ?? 0,
          minutes: el.stats?.minutes ?? 0,
          bonus: el.stats?.bonus ?? 0,
        });
        elementsByFixture.set(fixId, list);
      }
    }

    const provisionalBonusById = new Map<number, number>();
    for (const [fixId, list] of elementsByFixture.entries()) {
      if (!fixtureStarted.get(fixId)) continue;
      const alreadyAwarded = list.some((p) => p.bonus > 0);
      if (!alreadyAwarded) {
        const bonusMap = computeFixtureBonus(list);
        bonusMap.forEach((val, id) => provisionalBonusById.set(id, val));
      }
    }

    const elements: Record<number, LiveElementOutput> = {};
    for (const el of liveData.elements || []) {
      const s = el.stats || {};
      const officialBonus = s.bonus ?? 0;
      const provBonus = officialBonus > 0 ? 0 : (provisionalBonusById.get(el.id) ?? 0);
      elements[el.id] = {
        total_points: (s.total_points ?? 0) + provBonus,
        provisional_bonus: provBonus,
        minutes: s.minutes ?? 0,
        bps: s.bps ?? 0,
        bonus: officialBonus,
        goals_scored: s.goals_scored ?? 0,
        assists: s.assists ?? 0,
        clean_sheets: s.clean_sheets ?? 0,
      };
    }

    return NextResponse.json({
      success: true,
      event: gw,
      elements,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
