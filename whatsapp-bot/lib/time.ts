// Converting between the boss's local wall-clock time and UTC instants.

/** Offset in minutes of `timeZone` from UTC at the given instant (Lagos: +60). */
function offsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - instant.getTime()) / 60000);
}

const LOCAL_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})$/;

/** Parses "YYYY-MM-DD HH:mm" (or with a T) as wall-clock time in `timeZone`. */
export function parseLocal(local: string, timeZone: string): Date {
  const match = LOCAL_PATTERN.exec(local.trim());
  if (!match) throw new Error(`Time "${local}" must look like 2026-12-08 14:30`);
  const [, y, mo, d, h, mi] = match.map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) {
    throw new Error(`Time "${local}" is not a real date and time`);
  }
  const naive = Date.UTC(y, mo - 1, d, h, mi);
  // Two passes handle zones with daylight saving; Lagos has none.
  let instant = new Date(naive - offsetMinutes(new Date(naive), timeZone) * 60000);
  instant = new Date(naive - offsetMinutes(instant, timeZone) * 60000);
  return instant;
}

/** Formats an instant for people, e.g. "Tue 8 Dec 2026, 14:30". */
export function formatLocal(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(instant);
}

/** "YYYY-MM-DD HH:mm" in `timeZone`, the same shape parseLocal accepts. */
export function toLocalString(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}
