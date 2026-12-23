import { findCountryByCode, WORLD_COUNTRIES } from './countries';
import { normalizeWorldCupSlots } from './leagueScheduler';
import { CompetitionType, PlayerProfile } from './models';
import { getNameInitials } from '../utils/matchCalendar';

export interface SimParticipant {
  id: string;
  name: string;
  initials: string;
  countryCode: string;
  countryName: string;
  locality: string;
  elo: number;
  wins: number;
  draws: number;
  losses: number;
  points: number;
  groupName: string;
  seedInGroup: number;
  advances: boolean;
}

export interface SimMatchParticipantRef {
  name: string;
  initials: string;
  countryCode: string;
  seedLabel?: string;
  participant?: SimParticipant;
}

export interface SimMatch {
  id: string;
  roundNumber: number;
  phaseLabel: string;
  groupName?: string;
  scheduledAtMs: number;
  dueAtMs: number;
  white: SimMatchParticipantRef;
  black: SimMatchParticipantRef;
}

export interface SimGroup {
  name: string;
  members: SimParticipant[];
  advancesCount: number;
  rounds: Array<{
    roundNumber: number;
    scheduledAtMs: number;
    dueAtMs: number;
    matches: SimMatch[];
  }>;
}

export type SimStageKey = 'R128' | 'R64' | 'R32' | 'R16' | 'QF' | 'SF' | 'FINAL';

export interface SimBracketNode {
  id: string;
  stageKey: SimStageKey;
  stageLabel: string;
  matchLabel: string;
  roundNumber: number;
  scheduledAtMs: number;
  dueAtMs: number;
  white: SimMatchParticipantRef;
  black: SimMatchParticipantRef;
  children?: [SimBracketNode, SimBracketNode];
}

export interface SimCalendarRound {
  roundNumber: number;
  phaseLabel: string;
  isKnockout: boolean;
  scheduledAtMs: number;
  dueAtMs: number;
  matches: SimMatch[];
}

export interface TournamentSimulation {
  participantCount: number;
  roundIntervalDays: number;
  startAtMs: number;
  finalAtMs: number;
  groupCount: number;
  playersPerGroup: number;
  advancesPerGroup: number;
  groupStageRounds: number;
  qualifiersCount: number;
  bracketSize: 2 | 4 | 8 | 16 | 32 | 64 | 128;
  groups: SimGroup[];
  leftRoot: SimBracketNode | null;
  rightRoot: SimBracketNode | null;
  finalMatch: SimBracketNode;
  thirdPlaceMatch: SimMatch | null;
  stageHeaders: Array<{
    key: string;
    label: string;
    roundNumber: number;
    scheduledAtMs: number;
  }>;
  calendarRounds: SimCalendarRound[];
  summary: {
    totalMatches: number;
    groupMatches: number;
    knockoutMatches: number;
    totalRounds: number;
    totalDays: number;
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildCircleRoundRobin<T>(members: T[]): Array<Array<{ white: T; black: T }>> {
  if (members.length < 2) return [];
  const slots: Array<T | null> = [...members];
  if (slots.length % 2 === 1) slots.push(null);
  const n = slots.length;
  const numRounds = n - 1;
  const half = n / 2;
  const rounds: Array<Array<{ white: T; black: T }>> = [];

  for (let r = 0; r < numRounds; r++) {
    const pairs: Array<{ white: T; black: T }> = [];
    for (let i = 0; i < half; i++) {
      const a = slots[i];
      const b = slots[n - 1 - i];
      if (!a || !b) continue;
      const swap = (r + i) % 2 === 1;
      pairs.push({
        white: swap ? b : a,
        black: swap ? a : b,
      });
    }
    rounds.push(pairs);
    const last = slots.pop()!;
    slots.splice(1, 0, last);
  }
  return rounds;
}

function stageLabelForSize(size: 2 | 4 | 8 | 16 | 32 | 64 | 128): {
  key: SimStageKey;
  label: string;
} {
  switch (size) {
    case 128:
      return { key: 'R128', label: '64-avos' };
    case 64:
      return { key: 'R64', label: '32-avos' };
    case 32:
      return { key: 'R32', label: '16-avos' };
    case 16:
      return { key: 'R16', label: 'Oitavas' };
    case 8:
      return { key: 'QF', label: 'Quartas' };
    case 4:
      return { key: 'SF', label: 'Semifinal' };
    default:
      return { key: 'FINAL', label: 'Grande Final' };
  }
}

const SIM_FIRST_NAMES = [
  'Lucas', 'Mateus', 'Sofia', 'Tiago', 'Elena', 'Rafael', 'Amara', 'Diogo',
  'Kenji', 'Lukas', 'Camila', 'André', 'Nadia', 'Henrique', 'Inês', 'Gabriel',
  'Yuki', 'Carlos', 'Beatriz', 'Samuel', 'Amina', 'Daniel', 'Clara', 'Viktor',
  'Marco', 'Helena', 'Omar', 'Paulo', 'Mariana', 'Bruno', 'Zara', 'Filipe',
];

const SIM_LAST_NAMES = [
  'Silva', 'Ferreira', 'Mendes', 'Almeida', 'Santos', 'Costa', 'Weber', 'Rossi',
  'Sato', 'Diallo', 'Pereira', 'Oliveira', 'Moreira', 'Kowalski', 'Novak', 'Cardoso',
  'Nogueira', 'Lopes', 'Martins', 'Sousa', 'Gomes', 'Ribeiro', 'Teixeira', 'Baptista',
  'Fernandes', 'Rodrigues', 'Tavares', 'Monteiro', 'Duarte', 'Correia', 'Araújo', 'Vieira',
];

export function simulateTournament(params: {
  participantCount: number;
  roundIntervalDays: number;
  startAtMs: number;
  seed: number;
  scope?: 'GLOBAL' | 'LOCAL';
  countryCode?: string;
  compType?: CompetitionType;
  realPlayers?: PlayerProfile[];
}): TournamentSimulation {
  // Always x2 starting at 32 (32, 64, 128, 256) -> always 8 groups, half of each group advances!
  const count = Math.min(256, normalizeWorldCupSlots(params.participantCount || 32));
  const intervalDays = Math.max(1, Math.min(14, Math.round(params.roundIntervalDays || 2)));
  const intervalMs = intervalDays * DAY_MS;
  const baseStart = params.startAtMs > 0 ? params.startAtMs : Date.now();
  const isLocal = params.scope === 'LOCAL' && params.compType !== 'WORLD_CUP';
  const localCountry = findCountryByCode(params.countryCode || 'AO');

  // 1. Create simulated participants with real first+last names, initials, ELO & country flags
  const countryPool = seededShuffle(WORLD_COUNTRIES, params.seed + 17);
  const firstPool = seededShuffle(SIM_FIRST_NAMES, params.seed + 31);
  const lastPool = seededShuffle(SIM_LAST_NAMES, params.seed + 53);
  const randStats = mulberry32(params.seed + 77);
  const realList = (params.realPlayers ?? []).filter(
    (p) => !isLocal || p.countryCode.toUpperCase() === localCountry.code.toUpperCase()
  );

  const rawParticipants: Omit<SimParticipant, 'groupName' | 'seedInGroup' | 'advances'>[] = [];
  for (let i = 0; i < count; i++) {
    if (i < realList.length) {
      const rp = realList[i];
      rawParticipants.push({
        id: rp.userId,
        name: rp.displayName,
        initials: getNameInitials(rp.displayName),
        countryCode: rp.countryCode,
        countryName: rp.countryName || findCountryByCode(rp.countryCode).name,
        locality: rp.locality || 'Arena Oficial',
        elo: rp.elo,
        wins: rp.wins,
        draws: rp.draws,
        losses: rp.losses,
        points: rp.worldCupPoints,
      });
      continue;
    }

    const fName = firstPool[i % firstPool.length];
    const lName = lastPool[(i + Math.floor(i / firstPool.length) * 3) % lastPool.length];
    const fullName = `${fName} ${lName}`;
    const elo = 1200 + Math.floor(randStats() * 850);
    const wins = Math.floor(randStats() * 14);
    const draws = Math.floor(randStats() * 5);
    const losses = Math.floor(randStats() * 8);
    const points = wins * 3 + draws;

    if (isLocal) {
      rawParticipants.push({
        id: `sim_${i + 1}`,
        name: fullName,
        initials: getNameInitials(fullName),
        countryCode: localCountry.code,
        countryName: localCountry.name,
        locality: localCountry.name,
        elo,
        wins,
        draws,
        losses,
        points,
      });
    } else {
      const c = countryPool[i % countryPool.length];
      rawParticipants.push({
        id: `sim_${i + 1}`,
        name: fullName,
        initials: getNameInitials(fullName),
        countryCode: c.code,
        countryName: c.name,
        locality: c.name,
        elo,
        wins,
        draws,
        losses,
        points,
      });
    }
  }

  // 2. Always 8 Groups (Grupo A .. Grupo H), half of each group advances!
  const shuffled = seededShuffle(rawParticipants, params.seed + 99);
  const groupCount = 8;
  const playersPerGroup = count / groupCount; // 4, 8, 16, 32
  const advancesPerGroup = Math.max(1, Math.floor(playersPerGroup / 2)); // 2, 4, 8, 16
  const letters = 'ABCDEFGH';
  const groupNames = Array.from({ length: groupCount }, (_, i) => `Grupo ${letters[i]}`);

  const buckets: SimParticipant[][] = Array.from({ length: groupCount }, () => []);
  shuffled.forEach((p, idx) => {
    const gIdx = idx % groupCount;
    const seedInGroup = buckets[gIdx].length + 1;
    const advances = seedInGroup <= advancesPerGroup;
    buckets[gIdx].push({
      ...p,
      groupName: groupNames[gIdx],
      seedInGroup,
      advances,
    });
  });

  // 3. Group stage Circle-Method round-robin schedule
  let maxGroupRound = 0;
  const groupMatchesByRound = new Map<number, SimMatch[]>();
  const groups: SimGroup[] = groupNames.map((gName, gIdx) => {
    const members = buckets[gIdx];
    const rrRounds = buildCircleRoundRobin(members);
    const rounds = rrRounds.map((pairs, rIdx) => {
      const roundNumber = rIdx + 1;
      maxGroupRound = Math.max(maxGroupRound, roundNumber);
      const scheduledAtMs = baseStart + rIdx * intervalMs;
      const dueAtMs = scheduledAtMs + intervalMs;

      const matches: SimMatch[] = pairs.map((pair, pIdx) => ({
        id: `g_${gIdx}_r${roundNumber}_m${pIdx}`,
        roundNumber,
        phaseLabel: 'Fase de Grupos',
        groupName: gName,
        scheduledAtMs,
        dueAtMs,
        white: {
          name: pair.white.name,
          initials: pair.white.initials,
          countryCode: pair.white.countryCode,
          seedLabel: gName,
          participant: pair.white,
        },
        black: {
          name: pair.black.name,
          initials: pair.black.initials,
          countryCode: pair.black.countryCode,
          seedLabel: gName,
          participant: pair.black,
        },
      }));

      const existing = groupMatchesByRound.get(roundNumber) ?? [];
      existing.push(...matches);
      groupMatchesByRound.set(roundNumber, existing);

      return { roundNumber, scheduledAtMs, dueAtMs, matches };
    });

    return { name: gName, members, advancesCount: advancesPerGroup, rounds };
  });

  // 4. Knockout bracket size = count / 2 (16 for 32, 32 for 64, 64 for 128, 128 for 256)
  const qualifiers = groups.flatMap((g) => g.members.filter((m) => m.advances));
  const bracketSize = Math.min(128, Math.max(16, count / 2)) as 16 | 32 | 64 | 128;

  // World Cup cross-group seeding across pairs (A,B), (C,D), (E,F), (G,H):
  // Left side gets rº of A vs (k+1-r)º of B; Right side gets rº of B vs (k+1-r)º of A
  const leftPairs: Array<[SimMatchParticipantRef, SimMatchParticipantRef]> = [];
  const rightPairs: Array<[SimMatchParticipantRef, SimMatchParticipantRef]> = [];

  for (let g = 0; g + 1 < groupCount; g += 2) {
    const gA = groups[g];
    const gB = groups[g + 1];
    const letterA = gA.name.replace('Grupo ', '');
    const letterB = gB.name.replace('Grupo ', '');

    for (let r = 0; r < advancesPerGroup; r++) {
      const oppR = advancesPerGroup - 1 - r;
      const aTop = gA.members[r];
      const bOpp = gB.members[oppR];
      const bTop = gB.members[r];
      const aOpp = gA.members[oppR];

      leftPairs.push([
        {
          name: aTop.name,
          initials: aTop.initials,
          countryCode: aTop.countryCode,
          seedLabel: `${r + 1}º ${letterA}`,
          participant: aTop,
        },
        {
          name: bOpp.name,
          initials: bOpp.initials,
          countryCode: bOpp.countryCode,
          seedLabel: `${oppR + 1}º ${letterB}`,
          participant: bOpp,
        },
      ]);
      rightPairs.push([
        {
          name: bTop.name,
          initials: bTop.initials,
          countryCode: bTop.countryCode,
          seedLabel: `${r + 1}º ${letterB}`,
          participant: bTop,
        },
        {
          name: aOpp.name,
          initials: aOpp.initials,
          countryCode: aOpp.countryCode,
          seedLabel: `${oppR + 1}º ${letterA}`,
          participant: aOpp,
        },
      ]);
    }
  }

  // 5. Build Symmetrical Binary Trees for Left & Right Halves
  const knockoutSizes: Array<4 | 8 | 16 | 32 | 64 | 128> = [];
  if (bracketSize >= 128) knockoutSizes.push(128);
  if (bracketSize >= 64) knockoutSizes.push(64);
  if (bracketSize >= 32) knockoutSizes.push(32);
  if (bracketSize >= 16) knockoutSizes.push(16);
  knockoutSizes.push(8, 4);

  const stageHeaders: TournamentSimulation['stageHeaders'] = [];
  const knockoutCalendarByRound = new Map<
    number,
    { label: string; matches: SimMatch[]; scheduledAtMs: number; dueAtMs: number }
  >();

  let currentRound = maxGroupRound + 1;

  function buildSideTree(
    side: 'L' | 'R',
    openingPairs: Array<[SimMatchParticipantRef, SimMatchParticipantRef]>,
    startRound: number
  ): SimBracketNode | null {
    const firstSize = knockoutSizes[0];
    const firstInfo = stageLabelForSize(firstSize);
    const firstScheduled = baseStart + (startRound - 1) * intervalMs;
    const firstDue = firstScheduled + intervalMs;

    let levelNodes: SimBracketNode[] = openingPairs.map((pair, idx) => {
      const globalNum = side === 'L' ? idx + 1 : openingPairs.length + idx + 1;
      return {
        id: `${side}_${firstInfo.key}_${idx + 1}`,
        stageKey: firstInfo.key,
        stageLabel: firstInfo.label,
        matchLabel: `${firstInfo.label} ${globalNum}`,
        roundNumber: startRound,
        scheduledAtMs: firstScheduled,
        dueAtMs: firstDue,
        white: pair[0],
        black: pair[1],
      };
    });

    const regFirst = knockoutCalendarByRound.get(startRound) ?? {
      label: firstInfo.label,
      matches: [],
      scheduledAtMs: firstScheduled,
      dueAtMs: firstDue,
    };
    levelNodes.forEach((node) => {
      regFirst.matches.push({
        id: node.id,
        roundNumber: startRound,
        phaseLabel: firstInfo.label,
        scheduledAtMs: firstScheduled,
        dueAtMs: firstDue,
        white: node.white,
        black: node.black,
      });
    });
    knockoutCalendarByRound.set(startRound, regFirst);

    for (let sIdx = 1; sIdx < knockoutSizes.length; sIdx++) {
      const roundNum = startRound + sIdx;
      const stageSize = knockoutSizes[sIdx];
      const stageInfo = stageLabelForSize(stageSize);
      const prevInfo = stageLabelForSize(knockoutSizes[sIdx - 1]);
      const scheduledAtMs = baseStart + (roundNum - 1) * intervalMs;
      const dueAtMs = scheduledAtMs + intervalMs;

      const nextLevel: SimBracketNode[] = [];
      for (let i = 0; i < levelNodes.length; i += 2) {
        const leftChild = levelNodes[i];
        const rightChild = levelNodes[i + 1];
        const idxInSide = i / 2;
        const sideCount = levelNodes.length / 2;
        const globalNum = side === 'L' ? idxInSide + 1 : sideCount + idxInSide + 1;

        nextLevel.push({
          id: `${side}_${stageInfo.key}_${idxInSide + 1}`,
          stageKey: stageInfo.key,
          stageLabel: stageInfo.label,
          matchLabel: `${stageInfo.label} ${globalNum}`,
          roundNumber: roundNum,
          scheduledAtMs,
          dueAtMs,
          white: {
            name: `Venc. ${leftChild.matchLabel}`,
            initials: '??',
            countryCode: '',
            seedLabel: prevInfo.key,
          },
          black: {
            name: `Venc. ${rightChild.matchLabel}`,
            initials: '??',
            countryCode: '',
            seedLabel: prevInfo.key,
          },
          children: [leftChild, rightChild],
        });
      }

      const regStage = knockoutCalendarByRound.get(roundNum) ?? {
        label: stageInfo.label,
        matches: [],
        scheduledAtMs,
        dueAtMs,
      };
      nextLevel.forEach((node) => {
        regStage.matches.push({
          id: node.id,
          roundNumber: roundNum,
          phaseLabel: stageInfo.label,
          scheduledAtMs,
          dueAtMs,
          white: node.white,
          black: node.black,
        });
      });
      knockoutCalendarByRound.set(roundNum, regStage);

      levelNodes = nextLevel;
    }

    return levelNodes[0] ?? null;
  }

  const leftRoot = buildSideTree('L', leftPairs, currentRound);
  const rightRoot = buildSideTree('R', rightPairs, currentRound);

  knockoutSizes.forEach((sz, idx) => {
    const info = stageLabelForSize(sz);
    const rNum = currentRound + idx;
    stageHeaders.push({
      key: info.key,
      label: info.label,
      roundNumber: rNum,
      scheduledAtMs: baseStart + (rNum - 1) * intervalMs,
    });
  });

  currentRound += knockoutSizes.length;

  // 6. Grand Final & 3rd Place Match
  const finalRoundNumber = currentRound;
  const finalScheduledAtMs = baseStart + (finalRoundNumber - 1) * intervalMs;
  const finalDueAtMs = finalScheduledAtMs + intervalMs;

  const finalMatch: SimBracketNode = {
    id: 'GRAND_FINAL',
    stageKey: 'FINAL',
    stageLabel: 'Grande Final',
    matchLabel: 'Grande Final',
    roundNumber: finalRoundNumber,
    scheduledAtMs: finalScheduledAtMs,
    dueAtMs: finalDueAtMs,
    white: { name: 'Venc. Semifinal 1', initials: 'S1', countryCode: '', seedLabel: 'Chave Esq.' },
    black: { name: 'Venc. Semifinal 2', initials: 'S2', countryCode: '', seedLabel: 'Chave Dir.' },
  };

  stageHeaders.push({
    key: 'FINAL',
    label: 'Grande Final',
    roundNumber: finalRoundNumber,
    scheduledAtMs: finalScheduledAtMs,
  });

  const thirdPlaceMatch: SimMatch = {
    id: 'THIRD_PLACE',
    roundNumber: finalRoundNumber,
    phaseLabel: 'Disputa 3º Lugar',
    scheduledAtMs: finalScheduledAtMs,
    dueAtMs: finalDueAtMs,
    white: { name: 'Perd. Semifinal 1', initials: 'P1', countryCode: '', seedLabel: '3º Lugar' },
    black: { name: 'Perd. Semifinal 2', initials: 'P2', countryCode: '', seedLabel: '3º Lugar' },
  };

  knockoutCalendarByRound.set(finalRoundNumber, {
    label: '3º Lugar & Grande Final',
    matches: [
      thirdPlaceMatch,
      {
        id: finalMatch.id,
        roundNumber: finalRoundNumber,
        phaseLabel: 'Grande Final',
        scheduledAtMs: finalScheduledAtMs,
        dueAtMs: finalDueAtMs,
        white: finalMatch.white,
        black: finalMatch.black,
      },
    ],
    scheduledAtMs: finalScheduledAtMs,
    dueAtMs: finalDueAtMs,
  });

  // 7. Assemble chronological Calendar Rounds
  const calendarRounds: SimCalendarRound[] = [];
  for (let r = 1; r <= maxGroupRound; r++) {
    const matches = groupMatchesByRound.get(r) ?? [];
    const scheduledAtMs = baseStart + (r - 1) * intervalMs;
    calendarRounds.push({
      roundNumber: r,
      phaseLabel: `Fase de Grupos • Rodada ${r}`,
      isKnockout: false,
      scheduledAtMs,
      dueAtMs: scheduledAtMs + intervalMs,
      matches,
    });
  }

  const koRoundNumbers = Array.from(knockoutCalendarByRound.keys()).sort((a, b) => a - b);
  for (const r of koRoundNumbers) {
    const entry = knockoutCalendarByRound.get(r)!;
    calendarRounds.push({
      roundNumber: r,
      phaseLabel: entry.label,
      isKnockout: true,
      scheduledAtMs: entry.scheduledAtMs,
      dueAtMs: entry.dueAtMs,
      matches: entry.matches,
    });
  }

  const groupMatches = calendarRounds
    .filter((r) => !r.isKnockout)
    .reduce((acc, r) => acc + r.matches.length, 0);
  const knockoutMatches = calendarRounds
    .filter((r) => r.isKnockout)
    .reduce((acc, r) => acc + r.matches.length, 0);
  const totalRounds = calendarRounds.length;
  const totalDays = Math.max(intervalDays, totalRounds * intervalDays);

  return {
    participantCount: count,
    roundIntervalDays: intervalDays,
    startAtMs: baseStart,
    finalAtMs: finalScheduledAtMs,
    groupCount,
    playersPerGroup,
    advancesPerGroup,
    groupStageRounds: maxGroupRound,
    qualifiersCount: qualifiers.length,
    bracketSize,
    groups,
    leftRoot,
    rightRoot,
    finalMatch,
    thirdPlaceMatch,
    stageHeaders,
    calendarRounds,
    summary: {
      totalMatches: groupMatches + knockoutMatches,
      groupMatches,
      knockoutMatches,
      totalRounds,
      totalDays,
    },
  };
}
