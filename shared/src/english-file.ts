/**
 * Recipe files can be written in German (rezept.yaml, zutaten, EL) or English (recipe.yaml, ingredients, tbsp).
 * The app always works with the German model; this file translates at the edge, when reading and writing YAML.
 */
type Obj = Record<string, unknown>;
export type FileLanguage = 'de' | 'en';

export const FILE_NAMES: Record<FileLanguage, { folder: string; recipe: string; notes: string }> = {
  de: { folder: 'rezepte', recipe: 'rezept.yaml', notes: 'notizen.md' },
  en: { folder: 'recipes', recipe: 'recipe.yaml', notes: 'notes.md' },
};

/** German key → English key, per level. Keys that are the same in both (id, tags, name, text, url) are left out. */
const KEYS = {
  root: {
    titel: 'title', untertitel: 'subtitle', variante: 'variant', portionen: 'servings', zeit: 'time', bilder: 'images', quelle: 'source',
    vorbereitung: 'setup', zutaten: 'ingredients', schritte: 'steps', erstellt: 'created', geaendert: 'updated',
  },
  zutaten: { menge: 'amount', einheit: 'unit', hinweis: 'note' },
  schritte: { nimmt: 'uses' },
  zeit: { gesamt_min: 'total_min', aktiv_min: 'active_min' },
  variante: { gruppe: 'group', nr: 'order', art: 'type' },
  video: { datei: 'file' },
} satisfies Record<string, Record<string, string>>;

const UNITS: Record<string, string> = {
  EL: 'tbsp', TL: 'tsp', Prise: 'pinch', Stück: 'piece', Zehe: 'clove', Bund: 'bunch', Dose: 'can', Packung: 'pack', Becher: 'tub',
  Scheibe: 'slice', Tasse: 'cup', 'nach Geschmack': 'to taste',
};
const UNITS_IN: Record<string, string> = {
  ...flip(UNITS),
  tablespoon: 'EL', tablespoons: 'EL', teaspoon: 'TL', teaspoons: 'TL', pinches: 'Prise', pieces: 'Stück', cloves: 'Zehe', bunches: 'Bund',
  cans: 'Dose', packs: 'Packung', package: 'Packung', packages: 'Packung', tubs: 'Becher', slices: 'Scheibe', cups: 'Tasse',
  ounce: 'oz', ounces: 'oz', pound: 'lb', pounds: 'lb', lbs: 'lb',
};
const VARIANT_TYPES: Record<string, string> = { variante: 'variant', kollektion: 'collection' };
const VARIANT_TYPES_IN = flip(VARIANT_TYPES);

function flip(o: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(o).map(([a, b]) => [b, a]));
}
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const lookup = (map: Record<string, string>, v: unknown) => (typeof v === 'string' && Object.hasOwn(map, v) ? map[v] : v);

function rename(o: Obj, map: Record<string, string>): Obj {
  const out: Obj = {};
  for (const [k, v] of Object.entries(o)) {
    const key = Object.hasOwn(map, k) ? map[k] : k;
    if (key !== k && Object.hasOwn(o, key)) throw new Error(`"${k}" and "${key}" mean the same, keep only one`);
    out[key] = v;
  }
  return out;
}

function convert(data: Obj, direction: FileLanguage): Obj {
  const map = (m: Record<string, string>) => (direction === 'en' ? m : flip(m));
  const sub = (x: unknown, level: keyof typeof KEYS) => (isObj(x) ? rename(x, map(KEYS[level])) : x);
  const key = (german: keyof typeof KEYS.root) => (direction === 'en' ? KEYS.root[german] : german);
  const out = rename(data, map(KEYS.root));
  const list = (k: string, f: (x: unknown) => unknown) => {
    if (Array.isArray(out[k])) out[k] = (out[k] as unknown[]).map(f);
  };
  const unitKey = direction === 'en' ? 'unit' : 'einheit';
  const typeKey = direction === 'en' ? 'type' : 'art';
  list(key('zutaten'), (x) => {
    const z = sub(x, 'zutaten');
    if (isObj(z) && unitKey in z) z[unitKey] = lookup(direction === 'en' ? UNITS : UNITS_IN, z[unitKey]);
    return z;
  });
  list(key('schritte'), (x) => sub(x, 'schritte'));
  for (const k of ['zeit', 'variante'] as const) if (key(k) in out) out[key(k)] = sub(out[key(k)], k);
  const variant = out[key('variante')];
  if (isObj(variant) && typeKey in variant) variant[typeKey] = lookup(direction === 'en' ? VARIANT_TYPES : VARIANT_TYPES_IN, variant[typeKey]);
  if ('video' in out) out.video = sub(out.video, 'video');
  return out;
}

/** A file counts as English as soon as it uses one English top-level key. */
export function fileLanguage(data: unknown): FileLanguage {
  const english = flip(KEYS.root);
  return isObj(data) && Object.keys(data).some((k) => Object.hasOwn(english, k)) ? 'en' : 'de';
}

/** Parsed YAML in either language → German model (not validated yet). Throws if a key appears in both languages. */
export function toGermanModel(data: unknown): unknown {
  return isObj(data) ? convert(data, 'de') : data;
}

/** German model → English file content. */
export function toEnglishFile(recipe: Obj): Obj {
  return convert(recipe, 'en');
}

/** "zutaten.3.menge: …" → "ingredients.3.amount: …", so that errors name the keys the file really uses. */
export function translateErrorPath(message: string): string {
  const m = message.match(/^([\w.]+)(: .*)$/s);
  if (!m) return message;
  const [first, ...rest] = m[1].split('.');
  const level = (KEYS as Record<string, Record<string, string>>)[first] ?? {};
  return [lookup(KEYS.root, first), ...rest.map((p) => lookup(level, p))].join('.') + m[2];
}
