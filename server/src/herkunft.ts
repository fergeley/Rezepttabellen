/** Ursprünge der Capacitor-App (androidScheme http/https, iOS). */
const APP_URSPRUENGE = new Set(['http://localhost', 'https://localhost', 'capacitor://localhost']);

/**
 * Darf diese Seite die API benutzen? Ohne Origin (curl, Navigation), von derselben Adresse oder aus der App.
 * Fremde Webseiten im Browser eines Geräts im Heimnetz bleiben draußen.
 */
export function erlaubteHerkunft(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || APP_URSPRUENGE.has(origin)) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
