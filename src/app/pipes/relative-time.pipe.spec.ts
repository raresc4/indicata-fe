import { RelativeTimePipe } from './relative-time.pipe';

const NOW = Date.parse('2026-12-24T12:00:00Z');

function ago(seconds: number): string {
  return new Date(NOW - seconds * 1000).toISOString();
}

describe('RelativeTimePipe', () => {
  const pipe = new RelativeTimePipe();

  it('says just now for the last minute and for future times', () => {
    expect(pipe.transform(ago(5), NOW)).toBe('just now');
    expect(pipe.transform(ago(-300), NOW)).toBe('just now');
  });

  it('uses minutes, hours and days', () => {
    expect(pipe.transform(ago(60), NOW)).toBe('1 minute ago');
    expect(pipe.transform(ago(15 * 60), NOW)).toBe('15 minutes ago');
    expect(pipe.transform(ago(2 * 3600), NOW)).toBe('2 hours ago');
    expect(pipe.transform(ago(24 * 3600), NOW)).toBe('yesterday');
    expect(pipe.transform(ago(3 * 86400), NOW)).toBe('3 days ago');
  });

  it('uses weeks, months and years', () => {
    expect(pipe.transform(ago(14 * 86400), NOW)).toBe('2 weeks ago');
    expect(pipe.transform(ago(65 * 86400), NOW)).toBe('2 months ago');
    expect(pipe.transform(ago(800 * 86400), NOW)).toBe('2 years ago');
  });

  it('returns an empty string for missing or invalid input', () => {
    expect(pipe.transform(null, NOW)).toBe('');
    expect(pipe.transform(undefined, NOW)).toBe('');
    expect(pipe.transform('not a date', NOW)).toBe('');
  });
});
