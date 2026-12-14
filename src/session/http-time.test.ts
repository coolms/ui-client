import { lifetimeFromServer, parseHttpDate, parseIsoDateTime } from './http-time.js';

describe('parseHttpDate', () => {
  it('reads IMF-fixdate', () => {
    expect(parseHttpDate('Thu, 24 Sep 2026 14:44:25 GMT')).toBe(Date.UTC(2026, 8, 24, 14, 44, 25));
  });

  it.each(['24 Sep 2026 14:44:25 GMT', 'Thu, 24 Sep 2026 14:44:25 UTC', 'Thu, 31 Feb 2026 10:00:00 GMT', 'Thu, 24 Sep 2026 25:00:00 GMT', ''])(
    'refuses %j',
    (value) => {
      expect(parseHttpDate(value)).toBeNull();
    },
  );
});

describe('parseIsoDateTime', () => {
  it.each([
    ['2026-09-24T14:59:25Z', Date.UTC(2026, 8, 24, 14, 59, 25)],
    ['2026-09-24T17:59:25+03:00', Date.UTC(2026, 8, 24, 14, 59, 25)],
    ['2026-09-24T09:29:25-05:30', Date.UTC(2026, 8, 24, 14, 59, 25)],
    ['2026-09-24T14:59:25.250Z', Date.UTC(2026, 8, 24, 14, 59, 25, 250)],
  ])('%s', (value, expected) => {
    expect(parseIsoDateTime(value)).toBe(expected);
  });

  it.each(['2026-09-24T14:59:25', '2026-09-24 14:59:25Z', '2026-02-30T00:00:00Z', '2026-09-24T14:59:25+24:00'])('refuses %j', (value) => {
    expect(parseIsoDateTime(value)).toBeNull();
  });
});

describe('lifetimeFromServer', () => {
  it("measures the lifetime on the server's clock, whatever zone expiresAt is written in", () => {
    expect(lifetimeFromServer('2026-09-24T17:59:25+03:00', 'Thu, 24 Sep 2026 14:44:25 GMT')).toBe(900_000);
    expect(lifetimeFromServer('2026-09-24T14:59:25+00:00', 'Thu, 24 Sep 2026 14:44:25 GMT')).toBe(900_000);
  });

  it.each([
    [null, 'Thu, 24 Sep 2026 14:44:25 GMT'],
    ['2026-09-24T14:59:25Z', null],
    ['not a date', 'Thu, 24 Sep 2026 14:44:25 GMT'],
    ['2026-09-24T14:44:25Z', 'Thu, 24 Sep 2026 14:44:25 GMT'],
    ['2026-09-24T14:40:00Z', 'Thu, 24 Sep 2026 14:44:25 GMT'],
  ])('is null for %j / %j', (expiresAt, date) => {
    expect(lifetimeFromServer(expiresAt, date)).toBeNull();
  });
});
