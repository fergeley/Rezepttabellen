/** Prüft alle (oder die angegebenen) Rezeptordner: npx tsx server/src/pruefen.ts [ordner …] */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FILE_NAMES, leseRezeptYaml, berechneLayout, ernaehrungVon, istSprache, setzeSprache, tr } from '@mrt/shared';
import { dateienIn, sammlungsSprache } from './store.ts';

if (istSprache(process.env.SPRACHE)) setzeSprache(process.env.SPRACHE);

const standard = fs.existsSync(path.join(os.homedir(), 'Rezepte')) ? path.join(os.homedir(), 'Rezepte') : 'data';
const daten = path.resolve(process.env.DATA_DIR ?? standard);
const art = sammlungsSprache(daten);
const basis = path.join(daten, FILE_NAMES[art].folder);
const ordner = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(basis).filter((d) => !d.startsWith('.'));
let fehler = 0;
for (const o of ordner) {
  const dir = path.isAbsolute(o) ? o : path.join(basis, path.basename(o));
  const dateien = dateienIn(dir, art);
  const res = dateien ? leseRezeptYaml(fs.readFileSync(dateien.yamlPfad, 'utf8')) : { ok: false as const, fehler: [tr('keine Rezeptdatei (rezept.yaml oder recipe.yaml)')] };
  if (!res.ok) {
    fehler++;
    console.log(`✗ ${path.basename(dir)}\n   ${res.fehler.join('\n   ')}`);
    continue;
  }
  const r = res.rezept;
  const fehlend = r.bilder.filter((b) => !fs.existsSync(path.join(dir, b)));
  const unbenutzt = r.zutaten.filter((z) => !r.schritte.some((s) => s.nimmt.includes(z.id))).map((z) => z.id);
  const l = berechneLayout(r);
  const warn = [
    ...dateien!.ignoriert.map((n) => tr('{0} wird nicht beachtet (doppelt)', n)),
    ...(fehlend.length ? [tr('Bild fehlt: {0}', fehlend.join(', '))] : []),
    ...(unbenutzt.length ? [tr('unbenutzte Zutaten: {0}', unbenutzt.join(', '))] : []),
    ...(ernaehrungVon(r.tags) ? [] : [tr('kein Ernährungs-Tag (Vegan, Vegetarisch, Pescetarisch oder Fleisch)')]),
  ];
  if (fehlend.length) fehler++;
  console.log(`${warn.length ? '⚠' : '✓'} ${path.basename(dir)}: ${tr('{0} Zutaten, {1} Schritte, {2} Spalten', r.zutaten.length, r.schritte.length, l.schrittSpalten)}${warn.length ? '\n   ' + warn.join('\n   ') : ''}`);
}
process.exit(fehler ? 1 : 0);
