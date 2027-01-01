import { tr } from '@mrt/shared';
import type { RezeptInfo, SammlungName, SammlungTypen, VorratArtikel } from '@mrt/shared';
import { ApiFehler, type RezeptVoll, type Store } from './types.ts';

/** Inhalt der exportierten Webseite (server/src/webseite.ts). */
export interface Schnappschuss {
  infos: RezeptInfo[];
  rezepte: RezeptVoll[];
  /** Rezept-id → Dateiname → data:-URL */
  bilder: Record<string, Record<string, string>>;
}

/**
 * Nur-Lese-Ansicht ohne Server: Alle Rezepte stecken in der Seite. Vorrat, Einkaufsliste, Favoriten
 * und Kochverlauf bleiben im Browser des jeweiligen Geräts.
 */
export class SchnappschussStore implements Store {
  readonly art = 'server' as const;
  constructor(private daten: Schnappschuss) {}

  async liste() {
    return this.daten.infos;
  }
  async laden(id: string) {
    const r = this.daten.rezepte.find((x) => x.id === id);
    if (!r) throw new ApiFehler(404, tr('Rezept nicht gefunden'));
    return structuredClone(r);
  }
  async speichern(): Promise<{ id: string }> {
    throw new ApiFehler(405, tr('Nur-Lese-Ansicht'));
  }
  async loeschen() {
    throw new ApiFehler(405, tr('Nur-Lese-Ansicht'));
  }
  medienUrl(r: { id: string }, name: string) {
    return this.daten.bilder[r.id]?.[name] ?? '';
  }

  private lesen<T>(name: string): T[] {
    try {
      const v = JSON.parse(localStorage.getItem(`mrt.web.${name}`) ?? '[]');
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  }
  private schreiben<T extends { id: string; geloescht?: boolean }>(name: string, neu: T[]) {
    const map = new Map(this.lesen<T>(name).map((e) => [e.id, e]));
    for (const e of neu) {
      if (e.geloescht) map.delete(e.id);
      else map.set(e.id, e);
    }
    localStorage.setItem(`mrt.web.${name}`, JSON.stringify([...map.values()]));
  }
  async vorratLaden() {
    return this.lesen<VorratArtikel>('vorrat');
  }
  async vorratSpeichern(artikel: VorratArtikel[]) {
    this.schreiben('vorrat', artikel);
  }
  async sammlungLaden<N extends SammlungName>(name: N) {
    return this.lesen<SammlungTypen[N]>(name);
  }
  async sammlungSpeichern<N extends SammlungName>(name: N, eintraege: SammlungTypen[N][]) {
    this.schreiben(name, eintraege);
  }
}

export function schnappschussAusSeite(): Schnappschuss | null {
  const text = document.getElementById('mrt-daten')?.textContent;
  return text ? (JSON.parse(text) as Schnappschuss) : null;
}
