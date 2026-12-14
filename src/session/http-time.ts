const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const IMF_FIXDATE = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), (\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT$/;
const ISO_8601 = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/;

function utc(year: number, month: number, day: number, hour: number, minute: number, second: number): number | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 60) {
    return null;
  }
  const value = Date.UTC(year, month - 1, day, hour, minute, Math.min(second, 59));
  const check = new Date(value);
  return check.getUTCDate() === day ? value : null;
}

/** Milliseconds since the epoch for an HTTP `Date` header in IMF-fixdate form, or `null`. */
export function parseHttpDate(value: string): number | null {
  const match = IMF_FIXDATE.exec(value.trim());
  if (!match) {
    return null;
  }
  const [, day, month, year, hour, minute, second] = match;
  return utc(Number(year), MONTHS.indexOf(month ?? '') + 1, Number(day), Number(hour), Number(minute), Number(second));
}

/** Milliseconds since the epoch for an ISO 8601 date-time with an explicit zone, or `null`. */
export function parseIsoDateTime(value: string): number | null {
  const match = ISO_8601.exec(value.trim());
  if (!match) {
    return null;
  }
  const [, year, month, day, hour, minute, second, fraction, zone] = match;
  const base = utc(Number(year), Number(month), Number(day), Number(hour), Number(minute), Number(second));
  if (base === null || zone === undefined) {
    return null;
  }
  const millis = fraction === undefined ? 0 : Math.floor(Number(('0.' + fraction).slice(0, 5)) * 1000);
  if (zone === 'Z') {
    return base + millis;
  }
  const sign = zone.startsWith('-') ? -1 : 1;
  const [zoneHours, zoneMinutes] = zone.slice(1).split(':').map(Number);
  if (zoneHours === undefined || zoneMinutes === undefined || zoneHours > 23 || zoneMinutes > 59) {
    return null;
  }
  return base + millis - sign * (zoneHours * 60 + zoneMinutes) * 60_000;
}

/**
 * The access token's lifetime in milliseconds, from two times on the server's clock:
 * the token's `expiresAt` and the response's `Date` header. The device clock is not involved.
 * `null` when either is missing or unparseable, or the lifetime is not positive.
 */
export function lifetimeFromServer(expiresAt: string | null | undefined, serverDate: string | null | undefined): number | null {
  if (!expiresAt || !serverDate) {
    return null;
  }
  const expiry = parseIsoDateTime(expiresAt);
  const now = parseHttpDate(serverDate);
  if (expiry === null || now === null || expiry <= now) {
    return null;
  }
  return expiry - now;
}
