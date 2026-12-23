import { PlayerProfile } from './models';

export const POINTS_PER_WIN = 3;
export const POINTS_PER_DRAW = 1;
export const POINTS_PER_LOSS = 0;

export function maxValidMonthlyPoints(player: Pick<PlayerProfile, 'wins' | 'draws'>): number {
  return player.wins * POINTS_PER_WIN + player.draws * POINTS_PER_DRAW;
}

export function currentUtcMonthKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function previousUtcMonthKey(monthKey: string = currentUtcMonthKey()): string {
  const parts = monthKey.split('-');
  if (parts.length !== 2) return currentUtcMonthKey();
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  if (Number.isNaN(year) || Number.isNaN(month)) return currentUtcMonthKey();
  if (month === 1) return `${year - 1}-12`;
  return `${year}-${String(month - 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const months = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  const idx = parseInt(parts[1], 10) - 1;
  return `${months[idx] ?? parts[1]} ${parts[0]}`;
}

export function isNewerMonth(candidate: string, baseline: string): boolean {
  if (!baseline) return Boolean(candidate);
  return candidate > baseline;
}

export function sortMonthlyRanking(players: PlayerProfile[]): PlayerProfile[] {
  return [...players].sort((a, b) => {
    if (b.worldCupPoints !== a.worldCupPoints) return b.worldCupPoints - a.worldCupPoints;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.elo !== a.elo) return b.elo - a.elo;
    return a.displayName.localeCompare(b.displayName);
  });
}

export function formatPlayerTitles(p: PlayerProfile): string {
  const parts: string[] = [];
  if (p.monthlyFirstPlaces > 0) parts.push(`${p.monthlyFirstPlaces}x 1º`);
  if (p.monthlySecondPlaces > 0) parts.push(`${p.monthlySecondPlaces}x 2º`);
  if (p.monthlyThirdPlaces > 0) parts.push(`${p.monthlyThirdPlaces}x 3º`);
  return parts.join(' • ');
}

export function computeEloUpdate(
  whiteElo: number,
  blackElo: number,
  whiteScore: number // 1.0 win, 0.5 draw, 0.0 loss
): { newWhiteElo: number; newBlackElo: number } {
  const k = 32;
  const expectedWhite = 1 / (1 + Math.pow(10, (blackElo - whiteElo) / 400));
  const expectedBlack = 1 - expectedWhite;
  const newWhiteElo = Math.max(100, Math.min(5000, Math.round(whiteElo + k * (whiteScore - expectedWhite))));
  const newBlackElo = Math.max(100, Math.min(5000, Math.round(blackElo + k * ((1 - whiteScore) - expectedBlack))));
  return { newWhiteElo, newBlackElo };
}
