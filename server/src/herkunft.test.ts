import { describe, expect, it } from 'vitest';
import { erlaubteHerkunft } from './herkunft.ts';

describe('erlaubteHerkunft', () => {
  it('lässt eigene Seite, App und Aufrufe ohne Origin zu', () => {
    expect(erlaubteHerkunft(undefined, '192.168.1.10:8080')).toBe(true);
    expect(erlaubteHerkunft('http://192.168.1.10:8080', '192.168.1.10:8080')).toBe(true);
    expect(erlaubteHerkunft('https://rezepte.example', 'rezepte.example')).toBe(true);
    expect(erlaubteHerkunft('http://localhost', '192.168.1.10:8080')).toBe(true);
  });
  it('sperrt fremde Webseiten', () => {
    expect(erlaubteHerkunft('https://evil.example', '192.168.1.10:8080')).toBe(false);
    expect(erlaubteHerkunft('http://192.168.1.10:9999', '192.168.1.10:8080')).toBe(false);
    expect(erlaubteHerkunft('null', '192.168.1.10:8080')).toBe(false);
  });
});
