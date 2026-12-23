import { CompetitionEntry, CompetitionFixture, CompetitionPhase } from './models';

export const WORLD_CUP_SLOT_TIERS = [32, 64, 128, 256, 512] as const;

/** Snaps any slot count to a valid World Cup x2 tier starting at 32 (32, 64, 128, 256, 512...). */
export function normalizeWorldCupSlots(raw: number): number {
  const n = Math.max(32, Math.round(raw || 32));
  let tier = 32;
  while (tier * 2 <= n && tier < 512) {
    tier *= 2;
  }
  return tier;
}

/** Proportional Top-N per country relative to World Cup slots (32->2, 64->4, 128->8, 256->16, 512->32). */
export function computeProportionalTopN(slots: number): number {
  return Math.max(1, Math.round(Math.max(16, slots) / 16));
}

export interface GeneratedWorldCupPlan {
  updatedEntries: CompetitionEntry[];
  fixtures: Omit<CompetitionFixture, 'id'>[];
  groupNames: string[];
  totalRounds: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Fisher-Yates random shuffle (returns a new array). */
export function shuffleRandom<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Circle Method (Berger tables) round-robin generator.
 * Guarantees every participant plays every other participant once,
 * with simultaneous matches grouped into true rounds spaced by roundIntervalDays.
 */
function buildCircleRoundRobin(
  members: CompetitionEntry[]
): Array<Array<{ white: CompetitionEntry; black: CompetitionEntry }>> {
  if (members.length < 2) return [];
  const slots: Array<CompetitionEntry | null> = [...members];
  if (slots.length % 2 === 1) {
    slots.push(null); // Virtual BYE slot
  }
  const n = slots.length;
  const numRounds = n - 1;
  const half = n / 2;
  const rounds: Array<Array<{ white: CompetitionEntry; black: CompetitionEntry }>> = [];

  for (let r = 0; r < numRounds; r++) {
    const roundPairs: Array<{ white: CompetitionEntry; black: CompetitionEntry }> = [];
    for (let i = 0; i < half; i++) {
      const a = slots[i];
      const b = slots[n - 1 - i];
      if (!a || !b) continue;
      // Alternate white/black by round & board parity for balanced colors
      const swap = (r + i) % 2 === 1;
      roundPairs.push({
        white: swap ? b : a,
        black: swap ? a : b,
      });
    }
    rounds.push(roundPairs);

    // Rotate all elements except index 0 clockwise
    const last = slots.pop()!;
    slots.splice(1, 0, last);
  }

  return rounds;
}

/**
 * Country-only Qualifier scheduler:
 * - Groups all enrolled players strictly by countryCode.
 * - Generates true round-robin rounds (every 2 days by default) so every player
 *   plays every other enrolled player from their own country.
 */
export function generateCountryQualifierPlan(
  competitionId: string,
  entries: CompetitionEntry[],
  roundIntervalDays: number = 2,
  startAtMs: number = Date.now()
): GeneratedWorldCupPlan {
  const active = entries.filter(
    (e) =>
      !e.eliminated &&
      e.participantStatus !== 'ELIMINADO' &&
      e.participantStatus !== 'DESCLASSIFICADO_WO'
  );

  const byCountry = new Map<string, CompetitionEntry[]>();
  for (const entry of active) {
    const code = (entry.countryCode || 'XX').trim().toUpperCase();
    const list = byCountry.get(code) ?? [];
    list.push(entry);
    byCountry.set(code, list);
  }

  const updatedEntries: CompetitionEntry[] = [];
  const fixtures: Omit<CompetitionFixture, 'id'>[] = [];
  const groupNames: string[] = [];
  const baseStart = startAtMs > 0 ? startAtMs : Date.now();
  const intervalMs = Math.max(1, roundIntervalDays) * DAY_MS;
  const groupLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let maxRound = 0;

  const sortedCountryCodes = Array.from(byCountry.keys()).sort();

  for (const code of sortedCountryCodes) {
    const members = shuffleRandom(byCountry.get(code) ?? []);
    const countryLabel = (members[0]?.countryName || code).trim();

    // Keep everyone from the same country in a single national table when <= 10 players;
    // for larger national pools, divide into balanced national groups of ~6 players.
    const subGroupCount = members.length <= 10 ? 1 : Math.ceil(members.length / 6);
    const countryGroups: string[] = [];
    for (let g = 0; g < subGroupCount; g++) {
      const name =
        subGroupCount === 1
          ? countryLabel.slice(0, 30)
          : `${countryLabel.slice(0, 20)} • Gr. ${groupLetters[g % groupLetters.length]}`.slice(
              0,
              30
            );
      countryGroups.push(name);
      groupNames.push(name);
    }

    const assigned = members.map((entry, idx) => ({
      ...entry,
      groupName: countryGroups[idx % subGroupCount],
      points: 0,
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      qualified: false,
      eliminated: false,
    }));
    updatedEntries.push(...assigned);

    for (const gName of countryGroups) {
      const groupMembers = assigned.filter((e) => e.groupName === gName);
      const rounds = buildCircleRoundRobin(groupMembers);
      rounds.forEach((pairs, rIdx) => {
        const roundNumber = rIdx + 1;
        maxRound = Math.max(maxRound, roundNumber);
        const scheduledAtMs = baseStart + rIdx * intervalMs;
        const dueAtMs = scheduledAtMs + intervalMs;

        for (const pair of pairs) {
          fixtures.push({
            competitionId,
            roundNumber,
            scheduledAtMs,
            dueAtMs,
            whiteUserId: pair.white.userId,
            whiteName: pair.white.displayName.slice(0, 40),
            whiteCountry: pair.white.countryCode.slice(0, 4),
            blackUserId: pair.black.userId,
            blackName: pair.black.displayName.slice(0, 40),
            blackCountry: pair.black.countryCode.slice(0, 4),
            matchId: '',
            status: 'SCHEDULED',
            winnerId: '',
            resultLabel: gName.slice(0, 20),
          });
        }
      });
    }
  }

  return {
    updatedEntries,
    fixtures,
    groupNames,
    totalRounds: Math.max(1, maxRound),
  };
}

/**
 * World Cup / League Full Calendar Generator:
 * 1. Shuffles all participants randomly into balanced groups (up to 4 per group).
 * 2. Generates Circle-Method group-stage rounds spaced by roundIntervalDays (2 days default).
 * 3. Appends the full scheduled Knockout Bracket calendar (Oitavas -> Quartas -> Semifinais -> 3º Lugar & Grande Final)
 *    with exact dates all the way to the Final.
 */
export function generateGroupStagePlan(
  competitionId: string,
  entries: CompetitionEntry[],
  roundIntervalDays: number = 2,
  startAtMs: number = Date.now()
): GeneratedWorldCupPlan {
  const active = entries.filter(
    (e) =>
      !e.eliminated &&
      e.participantStatus !== 'ELIMINADO' &&
      e.participantStatus !== 'DESCLASSIFICADO_WO'
  );

  // Random draw into 8 groups whenever 16+ players (32->8x4, 64->8x8, 128->8x16...)
  const shuffled = shuffleRandom(active);
  const groupCount =
    shuffled.length >= 16
      ? 8
      : shuffled.length <= 4
      ? 1
      : Math.max(2, Math.min(8, Math.ceil(shuffled.length / 4)));
  const groupLetters = 'ABCDEFGH';
  const groupNames: string[] = [];
  for (let i = 0; i < groupCount; i++) {
    groupNames.push(`Grupo ${groupLetters[i]}`);
  }

  const updatedEntries = shuffled.map((entry, idx) => ({
    ...entry,
    groupName: groupNames[idx % groupCount],
    points: 0,
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    qualified: false,
    eliminated: false,
  }));

  const baseStart = startAtMs > 0 ? startAtMs : Date.now();
  const intervalMs = Math.max(1, roundIntervalDays) * DAY_MS;
  const fixtures: Omit<CompetitionFixture, 'id'>[] = [];
  let maxGroupRound = 0;

  for (const gName of groupNames) {
    const members = updatedEntries.filter((e) => e.groupName === gName);
    const rounds = buildCircleRoundRobin(members);
    rounds.forEach((pairs, rIdx) => {
      const roundNumber = rIdx + 1;
      maxGroupRound = Math.max(maxGroupRound, roundNumber);
      const scheduledAtMs = baseStart + rIdx * intervalMs;
      const dueAtMs = scheduledAtMs + intervalMs;

      for (const pair of pairs) {
        fixtures.push({
          competitionId,
          roundNumber,
          scheduledAtMs,
          dueAtMs,
          whiteUserId: pair.white.userId,
          whiteName: pair.white.displayName.slice(0, 40),
          whiteCountry: pair.white.countryCode.slice(0, 4),
          blackUserId: pair.black.userId,
          blackName: pair.black.displayName.slice(0, 40),
          blackCountry: pair.black.countryCode.slice(0, 4),
          matchId: '',
          status: 'SCHEDULED',
          winnerId: '',
          resultLabel: gName.slice(0, 20),
        });
      }
    });
  }

  // Build full Knockout Calendar up to the Grand Final:
  // Half of each group advances to the next phase (32->16, 64->32, 128->64, 256->128...)
  let nextRound = maxGroupRound + 1;
  const perGroupAdvances = groupNames.map((gName) => {
    const gSize = updatedEntries.filter((e) => e.groupName === gName).length;
    return Math.max(1, Math.floor(gSize / 2));
  });
  const totalQualifiers =
    groupCount === 1
      ? Math.max(2, Math.min(4, Math.floor(updatedEntries.length / 2) || updatedEntries.length))
      : perGroupAdvances.reduce((acc, v) => acc + v, 0);

  // Determine starting knockout bracket size (power of 2: 2, 4, 8, 16, 32, 64, 128)
  let bracketSize = 2;
  for (const size of [4, 8, 16, 32, 64, 128]) {
    if (totalQualifiers >= size) {
      bracketSize = size;
    }
  }

  const stageDefs: Array<{ size: number; label: string; tag: string }> = [];
  if (bracketSize >= 128) stageDefs.push({ size: 128, label: '64-avos', tag: 'R128' });
  if (bracketSize >= 64) stageDefs.push({ size: 64, label: '32-avos', tag: 'R64' });
  if (bracketSize >= 32) stageDefs.push({ size: 32, label: '16-avos', tag: 'R32' });
  if (bracketSize >= 16) stageDefs.push({ size: 16, label: 'Oitavas', tag: 'R16' });
  if (bracketSize >= 8) stageDefs.push({ size: 8, label: 'Quartas', tag: 'QF' });
  if (bracketSize >= 4) stageDefs.push({ size: 4, label: 'Semifinal', tag: 'SF' });

  for (let sIdx = 0; sIdx < stageDefs.length; sIdx++) {
    const stage = stageDefs[sIdx];
    const matchCount = stage.size / 2;
    const scheduledAtMs = baseStart + (nextRound - 1) * intervalMs;
    const dueAtMs = scheduledAtMs + intervalMs;

    for (let m = 0; m < matchCount; m++) {
      let whiteLabel = `Classificado ${m * 2 + 1}`;
      let blackLabel = `Classificado ${m * 2 + 2}`;
      if (sIdx === 0 && groupCount >= 2) {
        const gA = groupNames[(m * 2) % groupCount];
        const gB = groupNames[(m * 2 + 1) % groupCount];
        whiteLabel = `1º ${gA}`;
        blackLabel = `2º ${gB}`;
      } else if (sIdx > 0) {
        const prev = stageDefs[sIdx - 1];
        whiteLabel = `Venc. ${prev.label} ${m * 2 + 1}`;
        blackLabel = `Venc. ${prev.label} ${m * 2 + 2}`;
      }

      fixtures.push({
        competitionId,
        roundNumber: nextRound,
        scheduledAtMs,
        dueAtMs,
        whiteUserId: `TBD_${stage.tag}_${m + 1}_W`,
        whiteName: whiteLabel.slice(0, 40),
        whiteCountry: '',
        blackUserId: `TBD_${stage.tag}_${m + 1}_B`,
        blackName: blackLabel.slice(0, 40),
        blackCountry: '',
        matchId: '',
        status: 'SCHEDULED',
        winnerId: '',
        resultLabel: `${stage.label} ${m + 1}`.slice(0, 20),
      });
    }
    nextRound += 1;
  }

  // 3rd Place match (when 4+ players) + Grand Final
  if (updatedEntries.length >= 2) {
    const finalScheduledAtMs = baseStart + (nextRound - 1) * intervalMs;
    const finalDueAtMs = finalScheduledAtMs + intervalMs;

    if (bracketSize >= 4) {
      fixtures.push({
        competitionId,
        roundNumber: nextRound,
        scheduledAtMs: finalScheduledAtMs,
        dueAtMs: finalDueAtMs,
        whiteUserId: 'TBD_3RD_W',
        whiteName: 'Perd. Semifinal 1',
        whiteCountry: '',
        blackUserId: 'TBD_3RD_B',
        blackName: 'Perd. Semifinal 2',
        blackCountry: '',
        matchId: '',
        status: 'SCHEDULED',
        winnerId: '',
        resultLabel: 'Disputa 3º Lugar',
      });
    }

    fixtures.push({
      competitionId,
      roundNumber: nextRound,
      scheduledAtMs: finalScheduledAtMs,
      dueAtMs: finalDueAtMs,
      whiteUserId: 'TBD_FINAL_W',
      whiteName: bracketSize >= 4 ? 'Venc. Semifinal 1' : '1º Grupo A',
      whiteCountry: '',
      blackUserId: 'TBD_FINAL_B',
      blackName: bracketSize >= 4 ? 'Venc. Semifinal 2' : '2º Grupo A',
      blackCountry: '',
      matchId: '',
      status: 'SCHEDULED',
      winnerId: '',
      resultLabel: 'Grande Final',
    });
  }

  return {
    updatedEntries,
    fixtures,
    groupNames,
    totalRounds: Math.max(1, nextRound),
  };
}

export function isPlaceholderUserId(uid: string): boolean {
  return !uid || uid.startsWith('TBD_');
}

export function generateKnockoutNextRound(
  competitionId: string,
  entries: CompetitionEntry[],
  currentPhase: CompetitionPhase,
  roundIntervalDays: number = 2
): {
  nextPhase: CompetitionPhase;
  fixtures: Omit<CompetitionFixture, 'id'>[];
  qualifiers: CompetitionEntry[];
} {
  const active = [...entries]
    .filter((e) => !e.eliminated && e.participantStatus !== 'ELIMINADO')
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.elo - a.elo;
    });

  let qualifiers: CompetitionEntry[] = [];
  if (currentPhase === 'QUALIFIERS' || currentPhase === 'GROUP_STAGE') {
    const groups = Array.from(new Set(active.map((e) => e.groupName))).sort();
    for (const g of groups) {
      const gPlayers = active.filter((e) => e.groupName === g);
      const halfAdvance = Math.max(1, Math.floor(gPlayers.length / 2));
      qualifiers.push(...gPlayers.slice(0, halfAdvance));
    }
    if (qualifiers.length < 2) qualifiers = active.slice(0, 2);
  } else {
    qualifiers = active;
  }

  let nextPhase: CompetitionPhase = 'FINAL';
  if (qualifiers.length <= 2) nextPhase = 'FINAL';
  else if (qualifiers.length <= 4) nextPhase = 'SEMI_FINALS';
  else if (qualifiers.length <= 8) nextPhase = 'QUARTER_FINALS';
  else nextPhase = 'ROUND_OF_16';

  const now = Date.now();
  const intervalMs = Math.max(1, roundIntervalDays) * DAY_MS;
  const fixtures: Omit<CompetitionFixture, 'id'>[] = [];
  for (let i = 0; i + 1 < qualifiers.length; i += 2) {
    const a = qualifiers[i];
    const b = qualifiers[i + 1];
    fixtures.push({
      competitionId,
      roundNumber: Math.floor(i / 2) + 1,
      scheduledAtMs: now,
      dueAtMs: now + intervalMs,
      whiteUserId: a.userId,
      whiteName: a.displayName.slice(0, 40),
      whiteCountry: a.countryCode.slice(0, 4),
      blackUserId: b.userId,
      blackName: b.displayName.slice(0, 40),
      blackCountry: b.countryCode.slice(0, 4),
      matchId: '',
      status: 'SCHEDULED',
      winnerId: '',
      resultLabel: phaseLabelPt(nextPhase).slice(0, 20),
    });
  }

  return { nextPhase, fixtures, qualifiers };
}

export function phaseLabelPt(phase: string): string {
  switch (phase) {
    case 'QUALIFIERS':
      return 'Eliminatórias / Inscrições';
    case 'GROUP_STAGE':
      return 'Fase de Grupos';
    case 'ROUND_OF_16':
      return 'Oitavas de Final';
    case 'QUARTER_FINALS':
      return 'Quartas de Final';
    case 'SEMI_FINALS':
      return 'Semifinais';
    case 'FINAL':
      return 'Grande Final';
    case 'FINISHED':
      return 'Encerrado';
    default:
      return phase;
  }
}
