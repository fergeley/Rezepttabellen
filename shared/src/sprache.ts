import { EN } from './en.ts';

/**
 * Sprache der Oberfläche. Der deutsche Text ist zugleich der Schlüssel, fehlende Übersetzungen
 * bleiben also deutsch statt leer. Das Dateiformat (rezept.yaml) ist in allen Sprachen gleich.
 */
export const SPRACHEN = { de: 'Deutsch', en: 'English' } as const;
export type Sprache = keyof typeof SPRACHEN;

let aktuell: Sprache = 'de';

export const istSprache = (s: unknown): s is Sprache => typeof s === 'string' && s in SPRACHEN;
export function setzeSprache(s: Sprache) {
  aktuell = s;
}
export const sprache = (): Sprache => aktuell;
/** Für Zahlen, Datum und Sortierung */
export const locale = (): string => (aktuell === 'en' ? 'en-US' : 'de-DE');

/** Übersetzt einen deutschen Text; {0}, {1} … werden durch die weiteren Argumente ersetzt. */
export function tr(text: string, ...werte: (string | number)[]): string {
  const vorlage = aktuell === 'en' ? (EN[text] ?? text) : text;
  return werte.length ? vorlage.replace(/\{(\d+)\}/g, (ganz, i) => String(werte[Number(i)] ?? ganz)) : vorlage;
}
