/**
 * Alle Rezepte als eine einzelne HTML-Datei zum Lesen und Kochen, ohne Server:
 *   npm run build:webseite && DATA_DIR=… npx tsx server/src/webseite.ts aus.html
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { istSprache, setzeSprache, tr } from '@mrt/shared';
import { RezeptStore } from './store.ts';

if (istSprache(process.env.SPRACHE)) setzeSprache(process.env.SPRACHE);

const hier = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? path.join(hier, '../../data'));
const DIST = path.join(hier, '../../web/dist-webseite');
const ziel = process.argv[2];
if (!ziel) throw new Error('Aufruf: webseite.ts <ziel.html>');

const store = new RezeptStore(DATA_DIR);
store.abgleichen();
// Gültig ist, was sich jetzt lesen lässt; Kaputtes melden statt still weglassen
const alle = store.liste().map((info) => ({ info, detail: store.detail(info.id) }));
for (const { info, detail } of alle) if (!detail.rezept) console.warn(`⚠ ${tr('Übersprungen')}: ${info.id}${info.fehler ? ` (${info.fehler})` : ''}`);
const gut = alle.filter((a) => a.detail.rezept);
const infos = gut.map((a) => a.info);
const rezepte = gut.map((a) => a.detail);
const bilder: Record<string, Record<string, string>> = {};
for (const r of rezepte) {
  bilder[r.id] = {};
  for (const name of r.rezept?.bilder ?? []) {
    if (!r.medien.some((m) => m.name === name)) continue;
    const jpg = await sharp(store.medienPfad(r.id, name).pfad).rotate().resize({ width: 1000, withoutEnlargement: true }).flatten({ background: '#fff' }).jpeg({ quality: 72 }).toBuffer();
    bilder[r.id][name] = `data:image/jpeg;base64,${jpg.toString('base64')}`;
  }
}
store.schliessen();

const lesen = (p: string) => fs.readFileSync(path.join(DIST, p), 'utf8');
const datei = (endung: string) => {
  const treffer = fs.readdirSync(path.join(DIST, 'assets')).filter((n) => n.endsWith(endung));
  if (treffer.length !== 1) throw new Error(`Genau eine ${endung}-Datei erwartet, gefunden: ${treffer.length} (npm run build:webseite)`);
  return lesen(`assets/${treffer[0]}`);
};
const svg = `data:image/svg+xml;base64,${Buffer.from(lesen('favicon.svg')).toString('base64')}`;
const json = JSON.stringify({ infos, rezepte, bilder }).replace(/</g, '\\u003c').replaceAll('\uFFFD', '\\uFFFD');
const js = datei('.js').replaceAll('./favicon.svg', svg).replace(/<\/(script|body|head|html)/gi, '<\\/$1').replace(/<!--/g, '\\x3C!--').replaceAll('\uFFFD', '\\uFFFD'); // Claude-Artefakte lehnen das rohe Zeichen ab

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Recipe tables</title>
<meta name="claude:search" content="A personal recipe collection shown as Cooking for Engineers style tables: ingredients down the left, steps spanning what they combine. Search by title or ingredient, scale servings, start timers, tick off steps while cooking and keep a shopping list.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="${svg}">
<style>${datei('.css').replace(/<\/style/gi, '<\\/style')}</style>
</head>
<body>
<div id="app"></div>
<script id="mrt-daten" type="application/json">${json}</script>
<script type="module">${js}</script>
</body>
</html>
`;
fs.writeFileSync(ziel, html);
console.log(`${tr('{0} Rezepte', rezepte.length)}, ${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB → ${ziel}`);
if (Buffer.byteLength(html) > 16e6) console.warn('⚠ ' + tr('Größer als 16 MB: für ein Claude-Artefakt zu groß.'));
