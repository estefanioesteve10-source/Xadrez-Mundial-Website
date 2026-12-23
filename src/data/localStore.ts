import { ThemePreference } from './models';

const THEME_KEY = 'xadrez_mundial_theme_v1';
const LANGUAGE_KEY = 'xadrez_mundial_language_v1';
const GDPR_KEY = 'xadrez_mundial_gdpr_accepted_v1';
const SOLVED_PUZZLES_KEY = 'xadrez_mundial_solved_puzzles_v1';
const SOUND_MUTE_KEY = 'xadrez_mundial_sound_muted_v1';
const OFFLINE_SAVE_KEY = 'xadrez_mundial_offline_game_v1';
const PROCESSED_MATCHES_PREFIX = 'xadrez_mundial_processed_matches_v1_';
const CONTACT_EMAIL_KEY = 'xadrez_mundial_contact_email_v1';

export function getStoredTheme(): ThemePreference {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === 'DARK' || raw === 'LIGHT' || raw === 'SYSTEM') return raw;
  } catch {
    // ignore storage errors
  }
  return 'DARK';
}

export function saveStoredTheme(theme: ThemePreference): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export type AppLanguage = 'pt' | 'en' | 'es' | 'fr';

export function getStoredLanguage(): AppLanguage {
  try {
    const raw = localStorage.getItem(LANGUAGE_KEY);
    if (raw === 'pt' || raw === 'en' || raw === 'es' || raw === 'fr') return raw;
  } catch {
    // ignore storage errors
  }
  return 'pt';
}

export function saveStoredLanguage(lang: AppLanguage): void {
  try {
    localStorage.setItem(LANGUAGE_KEY, lang);
  } catch {
    // ignore
  }
}

export function getGdprAccepted(): boolean {
  try {
    return localStorage.getItem(GDPR_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setGdprAccepted(accepted: boolean): void {
  try {
    localStorage.setItem(GDPR_KEY, accepted ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function getSolvedPuzzles(): Set<string> {
  try {
    const raw = localStorage.getItem(SOLVED_PUZZLES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return new Set(parsed.map(String));
  } catch {
    // ignore
  }
  return new Set();
}

export function markPuzzleSolved(puzzleId: string): Set<string> {
  const current = getSolvedPuzzles();
  current.add(puzzleId);
  try {
    localStorage.setItem(SOLVED_PUZZLES_KEY, JSON.stringify(Array.from(current)));
  } catch {
    // ignore
  }
  return current;
}

export function getSoundMuted(): boolean {
  try {
    return localStorage.getItem(SOUND_MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(SOUND_MUTE_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export interface OfflineSavedGame {
  fen: string;
  difficultyId: string;
  playerColor: 'WHITE' | 'BLACK';
  moveHistory: string[];
  sanHistory: string[];
}

export function saveOfflineGame(game: OfflineSavedGame | null): void {
  try {
    if (!game) {
      localStorage.removeItem(OFFLINE_SAVE_KEY);
    } else {
      localStorage.setItem(OFFLINE_SAVE_KEY, JSON.stringify(game));
    }
  } catch {
    // ignore
  }
}

export function loadOfflineGame(): OfflineSavedGame | null {
  try {
    const raw = localStorage.getItem(OFFLINE_SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineSavedGame;
  } catch {
    return null;
  }
}

export function getProcessedMatchIds(uid: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${PROCESSED_MATCHES_PREFIX}${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return new Set(parsed.map(String));
  } catch {
    // ignore storage errors
  }
  return new Set();
}

export function addProcessedMatchIds(uid: string, ids: string[]): void {
  if (ids.length === 0) return;
  const merged = getProcessedMatchIds(uid);
  ids.forEach((id) => merged.add(id));
  try {
    localStorage.setItem(
      `${PROCESSED_MATCHES_PREFIX}${uid}`,
      JSON.stringify(Array.from(merged).slice(-500))
    );
  } catch {
    // ignore storage errors
  }
}

export function getCachedContactEmail(fallback: string): string {
  try {
    const raw = (localStorage.getItem(CONTACT_EMAIL_KEY) || '').trim();
    if (raw && raw.includes('@')) return raw;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function saveCachedContactEmail(email: string): void {
  try {
    const clean = email.trim();
    if (clean) {
      localStorage.setItem(CONTACT_EMAIL_KEY, clean);
    } else {
      localStorage.removeItem(CONTACT_EMAIL_KEY);
    }
  } catch {
    // ignore storage errors
  }
}
