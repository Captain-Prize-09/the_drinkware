import { formatDate, naira, plural } from '../utils/format';
import { safeNext } from '../pages/AuthPages';

describe('naira', () => {
  it('formats kobo as whole naira with separators', () => {
    expect(naira(450000)).toBe('₦4,500');
    expect(naira(0)).toBe('₦0');
  });
  it('shows a dash for missing values', () => {
    expect(naira(null)).toBe('—');
    expect(naira(undefined)).toBe('—');
  });
});

describe('plural', () => {
  it('picks singular or plural', () => {
    expect(plural(1, 'item')).toBe('1 item');
    expect(plural(3, 'item')).toBe('3 items');
  });
});

describe('formatDate', () => {
  it('formats an ISO date', () => {
    expect(formatDate('2026-12-06T10:00:00Z')).toMatch(/2026/);
  });
});

describe('safeNext (post-login redirect)', () => {
  it('allows same-site paths', () => {
    expect(safeNext('/checkout')).toBe('/checkout');
  });
  it('rejects external and protocol-relative URLs', () => {
    expect(safeNext('https://evil.example')).toBe('/account');
    expect(safeNext('//evil.example')).toBe('/account');
    expect(safeNext(null, '/admin')).toBe('/admin');
  });
});
