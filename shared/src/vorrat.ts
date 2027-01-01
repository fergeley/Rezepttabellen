import { z } from 'zod';
import { sprache } from './sprache.ts';

export const VORRAT_STATUS = ['da', 'knapp', 'leer'] as const;
export type VorratStatus = (typeof VORRAT_STATUS)[number];

export const KATEGORIEN = ['Gewürze', 'Öl & Essig', 'Vorratsschrank', 'Kühlschrank', 'Tiefkühl', 'Frisch', 'Getränke', 'Sonstiges'] as const;

export const VorratArtikelSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kategorie: z.string().optional(),
  status: z.enum(VORRAT_STATUS),
  /** zusätzlich zugeordnete Zutatennamen (normalisiert) – per Antippen im Rezept gelernt */
  begriffe: z.array(z.string()).default([]),
  geaendert: z.string().min(1),
  geloescht: z.boolean().optional(),
});
export type VorratArtikel = z.infer<typeof VorratArtikelSchema>;

export interface VorratAenderungen {
  rev: number;
  artikel: VorratArtikel[];
}

/** Beschreibende Wörter, die für die Zuordnung keine Rolle spielen. */
const FUELLWOERTER = new Set(
  [
    'frisch', 'frische', 'frischer', 'frischen', 'gross', 'grosse', 'grosser', 'grossen', 'klein', 'kleine', 'kleiner', 'kleinen',
    'fein', 'feine', 'grob', 'grobe', 'grobes', 'bio', 'glatt', 'glatte', 'kraus', 'krause', 'etwas', 'optional', 'ca', 'nach',
    'wahl', 'zum', 'zur', 'servieren', 'und', 'oder', 'am', 'stueck', 'z', 'b', 'mittelgross', 'mittelgrosse', 'reif', 'reife',
    'gut', 'gute', 'guter', 'beliebig', 'beliebige', 'evtl', 'gemahlen', 'gemahlene', 'gemahlener', 'gemahlenes',
    'getrocknet', 'getrocknete', 'getrockneter', 'getrocknetes',
  ],
);

const FUELLWOERTER_EN = new Set(
  (
    'fresh freshly large medium small big extra fine finely coarse coarsely ground grated chopped diced sliced minced peeled dried organic ripe ' +
    'about approx some optional plus more for serving to taste of the a an and or at room temperature softened melted unsalted salted ' +
    'all purpose kosher boneless skinless flat leaf leaves packed good quality'
  ).split(' '),
);
const fuellwoerter = () => (sprache() === 'en' ? FUELLWOERTER_EN : FUELLWOERTER);

function falten(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '');
}

/** Englische Mehrzahl → Einzahl („tomatoes“ → „tomato“, „berries“ → „berry“). */
function stammEn(wort: string): string {
  if (wort.length <= 3 || /(?:ss|us|is)$/.test(wort)) return wort;
  if (wort.endsWith('ies') && wort.length > 4) return `${wort.slice(0, -3)}y`;
  if (/(?:oes|shes|ches|xes|sses)$/.test(wort)) return wort.slice(0, -2);
  if (/(?:leaves|loaves|halves)$/.test(wort)) return `${wort.slice(0, -3)}f`;
  return wort.endsWith('s') ? wort.slice(0, -1) : wort;
}

function stamm(wort: string): string {
  if (sprache() === 'en') return stammEn(wort);
  if (wort.length <= 4) return wort;
  for (const endung of ['en', 'n', 'e', 's']) if (wort.endsWith(endung) && wort.length - endung.length >= 4) return wort.slice(0, -endung.length);
  return wort;
}

export function woerter(name: string): string[] {
  return falten(name.replace(/\([^)]*\)/g, ' '))
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !fuellwoerter().has(w))
    .map(stamm);
}

/** Vergleichsschlüssel eines Zutaten- oder Artikelnamens („große Zwiebeln“ → „zwiebel“). */
export function normalisiere(name: string): string {
  return woerter(name).join(' ');
}

/** Lesbarer Artikelname aus einem Zutatennamen („große Zwiebeln (ca. 600 g)“ → „Zwiebeln“). */
export function vorschlagName(name: string): string {
  let basis = name.replace(/\([^)]*\)/g, ' ');
  // bei Alternativen („Basilikum oder Petersilie“, „Zimt, gemahlen“) nur den ersten Teil
  const erster = basis.split(/\s+(?:oder|or|bzw\.?)\s+|\s*[,/]\s*/)[0];
  if (erster.trim() && !erster.trim().endsWith('-')) basis = erster;
  const roh = basis.split(/\s+/).filter((w) => {
    const f = falten(w).replace(/[^a-z0-9]/g, '');
    return w && (f === 'oder' || f === 'und' || !fuellwoerter().has(f));
  });
  const text = roh.join(' ').trim() || name.trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Findet den passenden Vorratsartikel zu einem Zutatennamen. */
export function findeArtikel(zutatName: string, vorrat: VorratArtikel[]): VorratArtikel | undefined {
  const schluessel = normalisiere(zutatName);
  if (!schluessel) return undefined;
  const aktiv = vorrat.filter((a) => !a.geloescht);
  const gelernt = aktiv.find((a) => a.begriffe.includes(schluessel));
  if (gelernt) return gelernt;
  const zw = new Set(schluessel.split(' '));
  let bester: VorratArtikel | undefined;
  let besteLaenge = 0;
  for (const a of aktiv) {
    const aw = woerter(a.name);
    if (!aw.length || !aw.every((w) => zw.has(w))) continue;
    const laenge = aw.join(' ').length + (aw.length === zw.size ? 1000 : 0); // exakter Treffer zuerst
    if (laenge > besteLaenge) {
      bester = a;
      besteLaenge = laenge;
    }
  }
  return bester;
}

export type EinkaufStatus = 'da' | 'knapp' | 'kaufen';

export function einkaufStatus(zutatName: string, vorrat: VorratArtikel[]): { status: EinkaufStatus; artikel?: VorratArtikel } {
  const artikel = findeArtikel(zutatName, vorrat);
  if (!artikel || artikel.status === 'leer') return { status: 'kaufen', artikel };
  return { status: artikel.status, artikel };
}

const KATEGORIE_REGELN: [string, RegExp][] = [
  ['Öl & Essig', /(oel|essig)\b/],
  ['Gewürze', /\b(salz|pfeffer|zimt|kreuzkuemmel|kumin|paprika|kurkuma|chiliflock|chilipulver|cayenne|oregano|piment|muskat|lorbeer|garam|curry ?pulver|currypulver|fenchelsam|koriandersam|senfsam|nelke|kardamom|sternanis|vanill|thymian getrocknet|getrocknet|gewuerz|masala|harissa|ras el)/],
  ['Kühlschrank', /\b(butter|sahne|kaese|parmesan|pecorino|joghurt|milch|ei|eier|feta|halloumi|mozzarella|paneer|chorizo|speck|bacon|pancetta|schinken|creme|frischkaes|mascarpon|quark|hackfleisch|haehnchen|schwein|rind|lachs|thunfisch frisch)/],
  ['Frisch', /\b(zwiebel|schalott|knoblauch|ingwer|petersili|basilikum|koriander|minze|dill|schnittlauch|kraeut|zitron|limett|tomat|gurk|paprikaschot|chilischot|salat|rucola|spinat|brokkoli|zucchin|aubergin|kartoffel|moehr|karott|fenchel|spargel|erbs|lauch|fruehlingszwiebel|pilz|champignon|apfel|beer|avocado|jalapeno)/],
  ['Vorratsschrank', /\b(nudel|linguin|rigaton|spaghett|pasta|reis|couscous|bulgur|lins|bohn|kichererbs|mehl|zucker|tomatenmark|dose|passiert|sojasauc|bruehe|honig|sirup|schokolad|kakao|keks|nuss|nuess|mandel|tortilla|wrap|chips|kokosmilch|backpulver|hefe|haferflock|brot|bloetterteig|blaetterteig|marmelad|senf|mayonnais|ketchup|kapern|olive)/],
  ['Getränke', /\b(wein|wodka|bier|rum|saft)\b/],
];

/** Reihenfolge zählt: „black pepper“ ist ein Gewürz, „bell pepper“ frisch; „coconut milk“ steht im Schrank. */
const KATEGORIE_REGELN_EN: [string, RegExp][] = [
  ['Vorratsschrank', /\b(peanut butter|almond butter|coconut milk|(?:chicken|beef|vegetable) (?:stock|broth)|(?:tomato) (?:paste|sauce|puree)|canned|cocoa butter|corn ?starch|cream of tartar|baking (?:soda|powder))/],
  ['Öl & Essig', /\b(oil|vinegar)\b/],
  ['Gewürze', /\b(salt|(?:black|white|ground|cayenne|szechuan) pepper|peppercorn|cinnamon|cumin|paprika|turmeric|chili (?:flake|powder)|red pepper flake|cayenne|oregano|allspice|nutmeg|bay lea|garam|curry powder|(?:fennel|coriander|mustard|sesame|caraway) seed|cloves? ground|cardamom|star anise|vanilla|(?:garlic|onion) powder|five.spice|seasoning|za.?atar|masala|harissa)/],
  ['Tiefkühl', /\bfrozen\b/],
  ['Kühlschrank', /\b(butter|buttermilk|cream|cheese|parmesan|pecorino|yogh?urt|milk|eggs?|feta|halloumi|mozzarella|cheddar|ricotta|mascarpone|paneer|tofu|chorizo|bacon|pancetta|ham|sausage|beef|chicken|pork|lamb|turkey|salmon|shrimp|prawn|cod|fish(?! sauce))\b/],
  ['Vorratsschrank', /\b(noodle|linguin|rigaton|spaghett|pasta|rice|couscous|bulgur|quinoa|lentil|beans?|chickpea|flour|sugar|soy sauce|fish sauce|honey|syrup|chocolate|cocoa|oats?|nuts?|walnut|pecan|almond|cashew|peanut|tortilla|panko|breadcrumb|bread|yeast|jam|mustard|mayo|ketchup|caper|olives?|raisin|stock|broth|sriracha|miso|tahini|espresso|coffee)/],
  ['Frisch', /\b(onion|shallot|scallion|garlic|ginger|parsley|basil|cilantro|coriander|mint|dill|chive|thyme|rosemary|sage|herb|lemon|lime|orange|tomato|cucumber|pepper|jalape|chil[ie]|lettuce|arugula|spinach|kale|broccoli|cauliflower|cabbage|zucchini|eggplant|potato|carrot|celery|fennel|asparagus|peas?|leek|mushroom|apple|banana|berry|berries|avocado|squash|pumpkin|corn|radish|beet)/],
  ['Getränke', /\b(wine|vodka|beer|rum|juice|water)\b/],
];

export function rateKategorie(name: string): string {
  if (sprache() === 'en') {
    const en = falten(name.replace(/\([^)]*\)/g, ' '));
    return KATEGORIE_REGELN_EN.find(([, re]) => re.test(en))?.[0] ?? 'Sonstiges';
  }
  // ungestemmte Wörter, damit die Muster („parmesan“, „tomat…“) greifen
  const n = falten(name.replace(/\([^)]*\)/g, ' ')).split(/[^a-z0-9]+/).filter(Boolean).join(' ');
  for (const [kat, re] of KATEGORIE_REGELN) if (re.test(n)) return kat;
  // zusammengesetzte Wörter: „Babyspinat“, „Gemüsebrühe“, „Kidneybohnen“ → hinterer Teil
  for (const wort of n.split(' ')) {
    for (let i = 1; i <= wort.length - 4; i++) {
      const teil = wort.slice(i);
      for (const [kat, re] of KATEGORIE_REGELN) if (re.test(teil)) return kat;
    }
  }
  return 'Sonstiges';
}
