import { istSprache, setzeSprache, sprache, type Sprache } from '@mrt/shared';

// Wird in main.ts zuerst importiert: Manche Beschriftungen entstehen schon beim Laden der Module.
function gespeichert(): string | null {
  try {
    return localStorage.getItem('mrt.sprache');
  } catch {
    return null;
  }
}
const wahl = gespeichert();
setzeSprache(istSprache(wahl) ? wahl : navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en');
document.documentElement.lang = sprache();

export function spracheWaehlen(s: Sprache) {
  try {
    localStorage.setItem('mrt.sprache', s);
  } catch {
    /* privat/gesperrt – egal */
  }
  location.reload();
}
