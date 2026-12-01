import { MAX_ESTIMATE_HOURS, parseEstimate } from './estimate';

describe('parseEstimate', () => {
  it('reads whole and half hours', () => {
    expect(parseEstimate('4')).toEqual({ ok: true, hours: 4 });
    expect(parseEstimate('2.5')).toEqual({ ok: true, hours: 2.5 });
  });

  // TJ's bug list: "0.5" was accepted but ".5" was not.
  it('reads hours written without a leading zero', () => {
    expect(parseEstimate('.5')).toEqual({ ok: true, hours: 0.5 });
    expect(parseEstimate(' .25 ')).toEqual({ ok: true, hours: 0.25 });
  });

  it('still rejects a lone dot or a trailing dot with nothing after it', () => {
    expect(parseEstimate('.')).toEqual({ ok: false });
    expect(parseEstimate('..5')).toEqual({ ok: false });
  });

  it('ignores surrounding spaces', () => {
    expect(parseEstimate('  6 ')).toEqual({ ok: true, hours: 6 });
  });

  it('treats blank as "not estimated yet"', () => {
    expect(parseEstimate('')).toEqual({ ok: true, hours: null });
    expect(parseEstimate('   ')).toEqual({ ok: true, hours: null });
  });

  it('accepts the largest allowed estimate but nothing above it', () => {
    expect(parseEstimate(String(MAX_ESTIMATE_HOURS))).toEqual({
      ok: true,
      hours: MAX_ESTIMATE_HOURS,
    });
    expect(parseEstimate(String(MAX_ESTIMATE_HOURS + 1))).toEqual({ ok: false });
  });

  it('rejects zero, negatives, and text', () => {
    expect(parseEstimate('0')).toEqual({ ok: false });
    expect(parseEstimate('-3')).toEqual({ ok: false });
    expect(parseEstimate('abc')).toEqual({ ok: false });
    expect(parseEstimate('4 hours')).toEqual({ ok: false });
    expect(parseEstimate('1e2')).toEqual({ ok: false });
  });
});
