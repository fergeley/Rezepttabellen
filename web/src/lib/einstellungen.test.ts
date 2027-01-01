import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { einstellungen } from './einstellungen.ts';

describe('overview layout setting', () => {
  let saved: Map<string, string>;
  beforeEach(() => {
    saved = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => void saved.set(k, v),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('starts on tiles', () => {
    expect(einstellungen.uebersicht).toBe('kacheln');
  });

  it('keeps a chosen layout', () => {
    einstellungen.uebersicht = 'details';
    expect(einstellungen.uebersicht).toBe('details');
    einstellungen.uebersicht = 'kacheln';
    expect(einstellungen.uebersicht).toBe('kacheln');
  });

  it('falls back to tiles when the removed Discover layout is saved', () => {
    saved.set('mrt.uebersicht', 'discover');
    expect(einstellungen.uebersicht).toBe('kacheln');
  });
});
