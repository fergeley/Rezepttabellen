import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RezeptStore, StoreFehler } from './store.ts';

const BILD = Buffer.from('fake-jpeg').toString('base64');
const rezept = (id: string, titel = 'Testrezept', bilder = ['bild-1.jpg']) => ({
  id,
  titel,
  bilder,
  tags: [],
  zutaten: [{ id: 'a', menge: 500, einheit: 'g', name: 'Nudeln' }],
  schritte: [{ id: 's1', text: 'kochen', nimmt: ['a'] }],
});

let dir: string;
let store: RezeptStore;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mrt-'));
  store = new RezeptStore(dir);
});
afterEach(() => {
  store.schliessen();
  fs.rmSync(dir, { recursive: true, force: true });
});

const fehlerStatus = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return (e as StoreFehler).status;
  }
  return 0;
};

describe('RezeptStore', () => {
  it('nimmt Rezepte ohne Bild, lehnt fehlende Bilddateien ab', () => {
    expect(fehlerStatus(() => store.speichern('ohne', { rezept: rezept('ohne', 'X', []), notizen: '', basisRev: null }))).toBe(0);
    expect(fehlerStatus(() => store.speichern('r1', { rezept: rezept('r1'), notizen: '', basisRev: null }))).toBe(400); // Datei fehlt
  });

  it('speichert lesbare Dateien und erkennt Konflikte', () => {
    const a = store.speichern('r1', { rezept: rezept('r1'), notizen: '## Tipp', basisRev: null, medien: { 'bild-1.jpg': BILD } });
    expect(a.slug).toBe('testrezept');
    const yaml = fs.readFileSync(path.join(dir, 'rezepte/testrezept/rezept.yaml'), 'utf8');
    expect(yaml).toContain('titel: Testrezept');
    expect(fs.readFileSync(path.join(dir, 'rezepte/testrezept/notizen.md'), 'utf8')).toBe('## Tipp\n');

    const b = store.speichern('r1', { rezept: rezept('r1'), notizen: 'neu', basisRev: a.rev });
    expect(b.rev).toBeGreaterThan(a.rev);
    // veraltete Basis → Konflikt
    expect(fehlerStatus(() => store.speichern('r1', { rezept: rezept('r1'), notizen: 'alt', basisRev: a.rev }))).toBe(409);
  });

  it('benennt den Ordner bei Titeländerung um und liefert Änderungen für den Sync', () => {
    const a = store.speichern('r1', { rezept: rezept('r1'), notizen: '', basisRev: null, medien: { 'bild-1.jpg': BILD } });
    store.speichern('r1', { rezept: rezept('r1', 'Käsespätzle'), notizen: '', basisRev: a.rev });
    expect(fs.existsSync(path.join(dir, 'rezepte/kaesespaetzle/bild-1.jpg'))).toBe(true);
    const { aenderungen } = store.aenderungen(a.rev);
    expect(aenderungen).toHaveLength(1);
    expect(aenderungen[0].slug).toBe('kaesespaetzle');
    expect(aenderungen[0].medien?.[0].name).toBe('bild-1.jpg');
  });

  it('übernimmt Handänderungen und Löschungen (Papierkorb + Tombstone)', () => {
    const a = store.speichern('r1', { rezept: rezept('r1'), notizen: '', basisRev: null, medien: { 'bild-1.jpg': BILD } });
    const datei = path.join(dir, 'rezepte/testrezept/rezept.yaml');
    fs.writeFileSync(datei, fs.readFileSync(datei, 'utf8').replace('Testrezept', 'Von Hand'));
    store.abgleichen();
    expect(store.liste()[0].titel).toBe('Von Hand');

    // neuer Ordner ohne ID bekommt eine
    fs.mkdirSync(path.join(dir, 'rezepte/handarbeit'));
    fs.writeFileSync(path.join(dir, 'rezepte/handarbeit/rezept.yaml'), 'titel: Handarbeit\n');
    store.abgleichen();
    expect(fs.readFileSync(path.join(dir, 'rezepte/handarbeit/rezept.yaml'), 'utf8')).toMatch(/^id: /);
    expect(store.liste().find((r) => r.titel === 'Handarbeit')?.bildFehlt).toBe(true);

    store.loeschen('r1', null);
    expect(fs.readdirSync(path.join(dir, 'papierkorb'))).toHaveLength(1);
    const tomb = store.aenderungen(a.rev).aenderungen.find((x) => x.id === 'r1');
    expect(tomb?.geloescht).toBe(true);
  });
});

describe('English collection (recipes/)', () => {
  const offen: RezeptStore[] = [];
  const neu = () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mrt-en-'));
    fs.mkdirSync(path.join(d, 'recipes/soup'), { recursive: true });
    fs.writeFileSync(path.join(d, 'recipes/soup/recipe.yaml'), 'title: Soup\ningredients:\n  - { id: a, amount: 1, unit: cup, name: water }\nsteps:\n  - { id: s1, text: boil, uses: [ a ] }\n');
    fs.writeFileSync(path.join(d, 'recipes/soup/notes.md'), 'Stir.\n');
    const s = new RezeptStore(d);
    offen.push(s);
    s.abgleichen();
    return { d, s };
  };
  afterEach(() => {
    for (const s of offen.splice(0)) {
      s.schliessen();
      fs.rmSync(s.dataDir, { recursive: true, force: true });
    }
  });
  it('reads, edits and adds recipes in English', () => {
    const { d, s } = neu();
    const [info] = s.liste();
    expect(info).toMatchObject({ titel: 'Soup', slug: 'soup' });
    const det = s.detail(info.id);
    expect(det).toMatchObject({ notizen: 'Stir.\n', medien: [], rezept: { zutaten: [{ einheit: 'Tasse' }] } });
    s.speichern(info.id, { rezept: det.rezept!, notizen: 'Stir well.', basisRev: det.rev });
    expect(fs.readdirSync(path.join(d, 'recipes/soup')).sort()).toEqual(['notes.md', 'recipe.yaml']);
    expect(fs.readFileSync(path.join(d, 'recipes/soup/recipe.yaml'), 'utf8')).toContain('unit: cup');
    s.speichern('n1', { rezept: rezept('n1', 'Stew', []), notizen: '', basisRev: null });
    expect(fs.readFileSync(path.join(d, 'recipes/stew/recipe.yaml'), 'utf8')).toMatch(/^title: Stew$/m);
    expect(fs.existsSync(path.join(d, 'rezepte'))).toBe(false);
  });
  it('refuses two collections side by side', () => {
    const { d } = neu();
    fs.mkdirSync(path.join(d, 'rezepte/alt'), { recursive: true });
    expect(() => new RezeptStore(d)).toThrow(/both/);
  });
  it('prefers the file name of the collection when a folder has both', () => {
    store.speichern('r1', { rezept: rezept('r1', 'Suppe', []), notizen: '', basisRev: null });
    fs.writeFileSync(path.join(dir, 'rezepte/suppe/recipe.yaml'), 'id: other\ntitle: Other\n');
    store.abgleichen();
    expect(store.liste().map((r) => r.titel)).toEqual(['Suppe']);
  });
});

describe('to-english.ts', () => {
  const YAML = `# family recipe
id: r1
titel: Suppe
vorbereitung: []
herkunft: Oma # unknown key
zutaten:
  - { id: a, menge: 2, einheit: EL, name: Öl } # the good one
schritte:
  - { id: s1, text: rühren, nimmt: [ a ] }
`;
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const read = (file: string) => fs.readFileSync(path.join(dir, file), 'utf8');
  const tree = () => fs.readdirSync(dir, { recursive: true }).map(String).filter((n) => !n.startsWith('index.sqlite')).sort();
  const run = () => {
    const r = spawnSync(process.execPath, ['--import', 'tsx', fileURLToPath(new URL('./to-english.ts', import.meta.url))], { env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8' });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  beforeEach(() => {
    put('rezepte/suppe/rezept.yaml', YAML);
    put('rezepte/suppe/notizen.md', 'Gut.\n');
  });

  it('renames only keys and units and keeps comments, unknown keys, photos and the originals', () => {
    put('rezepte/suppe/bild-1.jpg', 'x');
    put('recipes/.DS_Store', 'x');
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'mrt-out-'));
    fs.writeFileSync(path.join(outside, 'rezept.yaml'), YAML);
    fs.symlinkSync(outside, path.join(dir, 'rezepte/link'));
    expect(run()).toMatchObject({ code: 0 });
    expect(fs.readdirSync(path.join(dir, 'recipes/suppe')).sort()).toEqual(['bild-1.jpg', 'notes.md', 'recipe.yaml']);
    const en = read('recipes/suppe/recipe.yaml');
    for (const s of ['# family recipe', 'title: Suppe', 'setup: []', 'herkunft: Oma # unknown key', 'amount: 2, unit: tbsp', '# the good one', 'uses: [ a ]']) expect(en).toContain(s);
    const backup = fs.readdirSync(dir).find((n) => n.startsWith('rezepte-backup-'))!;
    expect(read(`${backup}/suppe/rezept.yaml`)).toBe(YAML);
    expect(read(`${backup}/suppe/notizen.md`)).toBe('Gut.\n');
    expect(fs.readdirSync(outside)).toEqual(['rezept.yaml']);
    expect(fs.readFileSync(path.join(outside, 'rezept.yaml'), 'utf8')).toBe(YAML);
    expect(fs.existsSync(path.join(dir, 'rezepte'))).toBe(false);
    fs.rmSync(outside, { recursive: true });
    expect(run()).toMatchObject({ code: 0, out: expect.stringContaining('Already English') });
  }, 30_000);

  it.each([
    ['two notes files', 'rezepte/suppe/notes.md', 'Other.\n', /notizen\.md and notes\.md/],
    ['two recipe files', 'rezepte/suppe/recipe.yaml', 'id: x\ntitle: X\n', /rezept\.yaml and recipe\.yaml/],
    ['a broken recipe', 'rezepte/kaputt/rezept.yaml', 'id: x\n', /kaputt: titel/],
    ['an unknown key that would gain a meaning', 'rezepte/b/rezept.yaml', 'id: x\ntitel: X\nservings: 4\n', /b: .*portionen/],
    ['a key in both languages', 'rezepte/b/rezept.yaml', 'id: x\ntitel: X\ntitle: Y\n', /"titel" and "title"/],
    ['something in recipes/', 'recipes/.keep', 'x', /recipes already exists/],
  ])('stops without changing anything: %s', (_, file, text, message) => {
    put(file, text);
    const before = tree();
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toMatch(message);
    expect(r.out).toContain('Nothing was changed.');
    expect(tree()).toEqual(before);
    expect(read('rezepte/suppe/rezept.yaml')).toBe(YAML);
  }, 30_000);
});
