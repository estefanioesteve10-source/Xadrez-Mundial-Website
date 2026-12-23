/**
 * Extracts uppercase initials of the participant's first and last name.
 * Examples:
 *  - "Estefânio Fernando" -> "EF"
 *  - "Maria Clara Silva" -> "MS"
 *  - "Magnus" -> "MA"
 */
export function getNameInitials(fullName?: string | null): string {
  const clean = (fullName || '').trim().replace(/\s+/g, ' ');
  if (!clean) return '??';
  const parts = clean.split(' ').filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const first = parts[0].charAt(0);
  const last = parts[parts.length - 1].charAt(0);
  return `${first}${last}`.toUpperCase();
}

/**
 * Returns the user's local IANA timezone + UTC offset label (e.g. "Africa/Luanda (UTC+1)").
 */
export function getUserTimeZoneLabel(): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const offsetStr = m === 0 ? `UTC${sign}${h}` : `UTC${sign}${h}:${String(m).padStart(2, '0')}`;
  return `${tz} (${offsetStr})`;
}

export function formatMatchDateTimeLocal(ms: number): string {
  if (!ms || ms <= 0) return '—';
  return new Date(ms).toLocaleString(undefined, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMatchShortDateTimeLocal(ms: number): string {
  if (!ms || ms <= 0) return '—';
  return new Date(ms).toLocaleString(undefined, {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatMatchTimeOnlyLocal(ms: number): string {
  if (!ms || ms <= 0) return '';
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toIcsUtcStamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}` +
    `${pad(d.getUTCMonth() + 1)}` +
    `${pad(d.getUTCDate())}T` +
    `${pad(d.getUTCHours())}` +
    `${pad(d.getUTCMinutes())}` +
    `${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export interface CalendarMatchEventInput {
  id: string;
  title: string;
  description: string;
  startAtMs: number;
  durationMinutes?: number;
  location?: string;
  alarmMinutesBefore?: number[];
}

/**
 * Generates and downloads a standard RFC 5545 .ics calendar file containing
 * VALARM reminders (default: 30 min and 10 min before match start).
 * Works natively on Android Calendar, iOS/Apple Calendar, Google Calendar, and Outlook.
 */
export function downloadMatchCalendarIcs(event: CalendarMatchEventInput): void {
  const start = event.startAtMs > 0 ? event.startAtMs : Date.now();
  const durationMs = Math.max(15, event.durationMinutes ?? 60) * 60 * 1000;
  const end = start + durationMs;
  const alarms = event.alarmMinutesBefore?.length ? event.alarmMinutesBefore : [30, 10];

  const alarmBlocks = alarms
    .map((mins) =>
      [
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `TRIGGER:-PT${Math.max(1, Math.round(mins))}M`,
        `DESCRIPTION:${escapeIcsText(`Lembrete (${mins} min): ${event.title}`)}`,
        'END:VALARM',
      ].join('\r\n')
    )
    .join('\r\n');

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Xadrez Mundial//Calendario Oficial//PT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.id.replace(/[^a-zA-Z0-9_-]/g, '_')}@xadrezmundial.app`,
    `DTSTAMP:${toIcsUtcStamp(Date.now())}`,
    `DTSTART:${toIcsUtcStamp(start)}`,
    `DTEND:${toIcsUtcStamp(end)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(event.description)}`,
    `LOCATION:${escapeIcsText(event.location || 'Xadrez Mundial (Arena Online)')}`,
    alarmBlocks,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsLines], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = event.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  a.href = url;
  a.download = `${safeName || 'jogo-xadrez-mundial'}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Builds a one-click Google Calendar event link with exact UTC start/end timestamps
 * (Google Calendar renders automatically in the user's own timezone).
 */
export function buildGoogleCalendarUrl(event: CalendarMatchEventInput): string {
  const start = event.startAtMs > 0 ? event.startAtMs : Date.now();
  const durationMs = Math.max(15, event.durationMinutes ?? 60) * 60 * 1000;
  const end = start + durationMs;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${toIcsUtcStamp(start)}/${toIcsUtcStamp(end)}`,
    details: event.description,
    location: event.location || 'Xadrez Mundial (Arena Online)',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
