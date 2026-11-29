// Port of app/src/main/java/com/preptime/model/Template.kt.
import { SpeakerClock } from './clock.js';

/** `null` when the template can be saved, otherwise a short message for the user. */
export function validate(t) {
  if (!t.name?.trim()) return 'Enter a name';
  if (!Number.isInteger(t.speakers) || t.speakers < 1 || t.speakers > 20) return 'Speakers must be 1 to 20';
  if (!(t.durationMs > 0)) return 'Duration must be more than zero';
  if (t.alertsMs.some((a) => !(a > 0) || a >= t.durationMs)) return 'Alerts must fall inside the duration';
  if (new Set(t.alertsMs).size !== t.alertsMs.length) return 'Alerts must be different';
  return null;
}

export const clockFor = (t) => new SpeakerClock({ durationMs: t.durationMs, alertsMs: [...t.alertsMs].sort((a, b) => a - b) });

/** Parses `90`, `7:00` or `1:30:00` into ms; NaN when it is not a time. */
export function parseTime(text) {
  const s = String(text).trim();
  if (!/^\d+(:\d{1,2}){0,2}$/.test(s)) return NaN;
  return s.split(':').reduce((acc, part) => acc * 60 + Number(part), 0) * 1000;
}

/** Comma or space separated times; empty text means no bells. */
export function parseTimes(text) {
  return String(text ?? '').split(/[\s,]+/).filter(Boolean).map(parseTime);
}
