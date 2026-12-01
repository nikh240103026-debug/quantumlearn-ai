/** Meeting services a class can use. The page only links to them. */
const MEETING_HOSTS = ["meet.google.com", "zoom.us", "teams.microsoft.com", "teams.live.com", "meet.jit.si", "webex.com"];

export function isMeetingHost(hostname: string): boolean {
  return MEETING_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

const OPENS_BEFORE = 15 * 60_000;
const CLOSES_AFTER = 30 * 60_000;

export type SessionPhase = "upcoming" | "open" | "ended";

export function sessionPhase(startsAt: string, minutes: number, now = Date.now()): SessionPhase {
  const start = Date.parse(startsAt);
  if (now < start - OPENS_BEFORE) return "upcoming";
  return now <= start + minutes * 60_000 + CLOSES_AFTER ? "open" : "ended";
}

const stamp = (time: number) => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, "");
const escape = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, " ");

export function sessionCalendar(session: { id: string; title: string; starts_at: string; minutes: number }, link: string, now = Date.now()): string {
  const start = Date.parse(session.starts_at);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//QuantumLearn AI//Classes//EN",
    "BEGIN:VEVENT",
    `UID:${session.id}@quantumlearn`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + session.minutes * 60_000)}`,
    `SUMMARY:${escape(session.title)}`,
    `URL:${link}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
