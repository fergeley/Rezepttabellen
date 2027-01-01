/**
 * Recipe files can be written in German (rezept.yaml, zutaten, EL) or English (recipe.yaml, ingredients, tbsp).
 * The app always works with the German model; this file translates at the edge, when reading and writing YAML.
 */
import { isAlias, isMap, isScalar, isSeq, parseDocument, type YAMLMap } from 'yaml';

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

/**
 * An extra English-looking key in a German file is ignored like any unknown key. But ingredients or steps
 * without their German twin always count, so a file that mixes both languages never loses them.
 */
export function fileLanguage(data: unknown): FileLanguage {
  if (!isObj(data)) return 'de';
  const has = (k: string) => Object.hasOwn(data, k);
  if ((has('ingredients') && !has('zutaten')) || (has('steps') && !has('schritte'))) return 'en';
  return !has('titel') && Object.values(KEYS.root).some(has) ? 'en' : 'de';
}

/** Parsed YAML in either language → German model (not validated yet). Throws if an English file has the same key in both languages. */
export function toGermanModel(data: unknown): unknown {
  return isObj(data) && fileLanguage(data) === 'en' ? convert(data, 'de') : data;
}

/** German model → English file content. */
export function toEnglishFile(recipe: Obj): Obj {
  return convert(recipe, 'en');
}

/**
 * Text of a German rezept.yaml → English. Only known keys, units and variant types are replaced,
 * so comments, unknown keys and the layout stay. The caller must read the result back and compare.
 */
export function yamlToEnglish(text: string): string {
  const doc = parseDocument(text);
  const node = (x: unknown) => (isAlias(x) ? x.resolve(doc) : x);
  const renameKeys = (x: unknown, map: Record<string, string>) => {
    const m = node(x);
    if (!isMap(m)) return null;
    for (const { key } of m.items) {
      if (!isScalar(key) || typeof key.value !== 'string' || !Object.hasOwn(map, key.value)) continue;
      const name = map[key.value];
      if (m.has(name)) throw new Error(`"${key.value}" and "${name}" are both used, keep only one`);
      key.value = name;
    }
    return m;
  };
  const replaceValue = (m: YAMLMap | null, key: string, map: Record<string, string>) => {
    const v = node(m?.get(key, true));
    if (isScalar(v)) v.value = lookup(map, v.value);
  };
  const root = renameKeys(doc.contents, KEYS.root);
  const items = (key: string) => {
    const list = node(root?.get(key, true));
    return isSeq(list) ? list.items : [];
  };
  for (const x of items('ingredients')) replaceValue(renameKeys(x, KEYS.zutaten), 'unit', UNITS);
  for (const x of items('steps')) renameKeys(x, KEYS.schritte);
  renameKeys(root?.get('time', true), KEYS.zeit);
  replaceValue(renameKeys(root?.get('variant', true), KEYS.variante), 'type', VARIANT_TYPES);
  renameKeys(root?.get('video', true), KEYS.video);
  return doc.toString({ lineWidth: 0 });
}

/** "zutaten.3.menge: …" → "ingredients.3.amount: …", so that errors name the keys, units and types the file really uses. */
export function translateErrorPath(message: string): string {
  const m = message.match(/^([\w.]+)(: .*)$/s);
  if (!m) return message;
  const [first, ...rest] = m[1].split('.');
  const level = (KEYS as Record<string, Record<string, string>>)[first] ?? {};
  const values = rest.at(-1) === 'einheit' ? UNITS : rest.at(-1) === 'art' ? VARIANT_TYPES : {};
  return [lookup(KEYS.root, first), ...rest.map((p) => lookup(level, p))].join('.') + m[2].replace(/"([^"]+)"/g, (_, v) => `"${lookup(values, v)}"`);
}
