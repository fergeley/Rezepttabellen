import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EINHEITEN, leseRezeptYaml, rezeptZuYaml, type Rezept } from './index.ts';

const english = `id: r1
title: Banana Nut Bread
servings: 10
time: { total_min: 90, active_min: 20 }
variant: { group: Bread, name: Nut, order: 2, type: collection }
images: [ a.jpg ]
video: { file: v.mp4 }
setup: [ Preheat oven ]
ingredients:
  - { id: butter, amount: 6, unit: tbsp, name: butter, note: 90 mL }
  - { id: garlic, amount: 2, unit: cloves, name: garlic }
  - { id: salt, unit: to taste, name: salt }
steps:
  - { id: s1, text: melt, uses: [ butter, garlic, salt ] }
created: '2027-01-01'
`;

describe('English recipe files', () => {
  it('reads English keys and units into the German model', () => {
    const r = leseRezeptYaml(english);
    expect(r).toMatchObject({ ok: true, rezept: {
      titel: 'Banana Nut Bread', portionen: 10, zeit: { gesamt_min: 90, aktiv_min: 20 }, variante: { gruppe: 'Bread', name: 'Nut', nr: 2, art: 'kollektion' },
      bilder: ['a.jpg'], video: { datei: 'v.mp4' }, vorbereitung: ['Preheat oven'], erstellt: '2027-01-01',
      zutaten: [{ menge: 6, einheit: 'EL', hinweis: '90 mL' }, { einheit: 'Zehe' }, { einheit: 'nach Geschmack' }], schritte: [{ nimmt: ['butter', 'garlic', 'salt'] }],
    } });
  });
  it('round-trips through English without losing anything', () => {
    const files = [english, readFileSync(new URL('./testdaten/rezept.yaml', import.meta.url), 'utf8')];
    for (const f of files) {
      const a = leseRezeptYaml(f);
      if (!a.ok) throw new Error(a.fehler.join());
      const yaml = rezeptZuYaml(a.rezept, 'en');
      expect(yaml).not.toMatch(/\b(titel|zutaten|schritte|menge|einheit|nimmt|hinweis|bilder)\b/);
      expect(leseRezeptYaml(yaml)).toEqual(a);
      expect(leseRezeptYaml(rezeptZuYaml(a.rezept))).toEqual(a);
    }
  });
  it('covers every unit', () => {
    const r: Rezept = { id: 'x', titel: 'T', tags: [], bilder: [], schritte: [], zutaten: EINHEITEN.map((einheit, i) => ({ id: `z${i}`, name: 'n', einheit })) };
    const yaml = rezeptZuYaml(r, 'en');
    expect(yaml).not.toMatch(/Stück|Prise|Zehe|Bund|Dose|Packung|Becher|Scheibe|Tasse|nach Geschmack|\bEL\b|\bTL\b/);
    expect(leseRezeptYaml(yaml)).toMatchObject({ ok: true, rezept: { zutaten: r.zutaten } });
  });
  it('names the English keys in errors and refuses the same key twice', () => {
    const bad = leseRezeptYaml(english.replace('amount: 6', 'amount: lots'));
    expect(bad).toMatchObject({ ok: false, fehler: [expect.stringMatching(/^ingredients\.0\.amount: /)] });
    expect(leseRezeptYaml(`${english}portionen: 4\n`)).toMatchObject({ ok: false, fehler: [expect.stringContaining('mean the same')] });
    const unit = leseRezeptYaml(english.replace('unit: tbsp', 'unit: handful'));
    expect(unit).toMatchObject({ ok: false, fehler: [expect.stringMatching(/^ingredients\.0\.unit: .*"tbsp".*"cup"/)] });
  });
  it('never drops ingredients or steps when a file mixes both languages', () => {
    const r = { ok: true, rezept: { titel: 'Banana Nut Bread', zutaten: [{}, {}, {}], schritte: [{}] } };
    for (const [en, de] of [['title', 'titel'], ['ingredients', 'zutaten'], ['steps', 'schritte']]) {
      expect(leseRezeptYaml(english.replace(`${en}:`, `${de}:`))).toMatchObject(r);
    }
  });
  it('reads a German file as German even with extra English keys', () => {
    expect(leseRezeptYaml('id: x\ntitel: B\ntitle: A\nsource: book\nservings: 3\n')).toEqual({ ok: true, rezept: { id: 'x', titel: 'B', tags: [], bilder: [], zutaten: [], schritte: [] } });
  });
});
