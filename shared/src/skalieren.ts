/** Rundet auf ein Vielfaches von `schritt`, aber nie auf 0. */
function runde(x: number, schritt: number): number {
  return Math.max(schritt, Math.round(x / schritt) * schritt);
}

/**
 * Menge für umgerechnete Portionen bzw. eine vorhandene Zutatmenge.
 * Gerundet wird so, wie man in der Küche abmisst: Gramm/Milliliter auf 1–50er-Schritte,
 * Löffel und Stückzahlen auf ¼ bzw. ½. „nach Geschmack“ bleibt unverändert.
 */
export function skaliereMenge(menge: number | null | undefined, einheit: string | undefined, faktor: number): number | null | undefined {
  if (menge == null || faktor === 1 || einheit === 'nach Geschmack') return menge;
  const x = menge * faktor;
  switch (einheit) {
    case 'g':
    case 'ml':
      return runde(x, x < 10 ? 1 : x < 100 ? 5 : x < 1000 ? 10 : 50);
    case 'kg':
    case 'l':
      return Math.round(runde(x, 0.05) * 100) / 100;
    case 'Prise':
      return runde(x, 1);
    case 'Tasse': {
      // Messbecher: ¼, ⅓, ½, ⅔, ¾
      const ganz = Math.floor(x);
      const stufen = [ganz ? 0 : 0.125, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1];
      return ganz + stufen.reduce((a, b) => (Math.abs(b - (x - ganz)) < Math.abs(a - (x - ganz)) ? b : a));
    }
    case 'TL':
      return runde(x, x < 0.5 ? 0.125 : x < 2 ? 0.25 : 0.5);
    default:
      return runde(x, x < 2 ? 0.25 : 0.5);
  }
}

/** Faktor aus einer vorhandenen Menge („ich habe 250 g statt 500 g“). */
export function faktorAusMenge(vorhanden: number, original: number | null | undefined): number | null {
  if (!original || !(vorhanden > 0)) return null;
  return vorhanden / original;
}

/** Gebinde: „1 Dose (400 g)“ meint je Stück, da darf die Angabe nicht mitwachsen. */
const JE_STUECK = new Set(['Stück', 'Zehe', 'Bund', 'Dose', 'Packung', 'Becher', 'Scheibe']);

/** Rechnet Gewichte und Volumen im Hinweis mit um („2 Bananen (250 g)“ → „4 Bananen (500 g)“). */
export function skaliereHinweis(hinweis: string | undefined, einheit: string | undefined, faktor: number): string | undefined {
  if (!hinweis || faktor === 1 || JE_STUECK.has(einheit ?? '') || /\b(?:each|per|je|à|pro)\b|à/i.test(hinweis)) return hinweis;
  return hinweis.replace(/(\d+(?:[.,]\d+)?)(\s?)(kg|g|ml|l|oz|lb)\b/gi, (_, zahl: string, luecke: string, e: string) => {
    const x = Number(zahl.replace(',', '.')) * faktor;
    const neu = String(x >= 10 ? Math.round(x) : Math.round(x * 10) / 10);
    return `${zahl.includes(',') ? neu.replace('.', ',') : neu}${luecke}${e}`;
  });
}
