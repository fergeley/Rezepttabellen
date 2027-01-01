/**
 * Converts a collection with German file, folder and field names to English ones:
 *   DATA_DIR=… npx tsx server/src/to-english.ts
 * Only names change; every recipe is read back and compared before anything is replaced.
 * Comments inside rezept.yaml are not kept. Stop the server first.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { FILE_NAMES, leseRezeptYaml, rezeptZuYaml } from '@mrt/shared';
import { dateienIn, sammlungsSprache } from './store.ts';

if (!process.env.DATA_DIR) throw new Error('Set DATA_DIR to the folder that contains rezepte/');
const data = path.resolve(process.env.DATA_DIR);
if (sammlungsSprache(data) === 'en') {
  console.log('Already English, nothing to do.');
  process.exit(0);
}
const from = path.join(data, FILE_NAMES.de.folder);
const to = path.join(data, FILE_NAMES.en.folder);
const work: { dir: string; yaml: string; files: NonNullable<ReturnType<typeof dateienIn>> }[] = [];
for (const name of fs.readdirSync(from)) {
  const dir = path.join(from, name);
  const files = fs.statSync(dir).isDirectory() ? dateienIn(dir) : null;
  if (!files) continue;
  const before = leseRezeptYaml(fs.readFileSync(files.yamlPfad, 'utf8'));
  if (!before.ok) throw new Error(`${name}: ${before.fehler.join('; ')}. Nothing was changed.`);
  const yaml = rezeptZuYaml(before.rezept, 'en');
  const after = leseRezeptYaml(yaml);
  if (!after.ok || !isDeepStrictEqual(after.rezept, before.rezept)) throw new Error(`${name}: would not survive the conversion. Nothing was changed.`);
  work.push({ dir, yaml, files });
}
for (const { dir, yaml, files } of work) {
  const target = path.join(dir, FILE_NAMES.en.recipe);
  fs.writeFileSync(`${target}.tmp`, yaml);
  fs.renameSync(`${target}.tmp`, target);
  if (files.yamlPfad !== target) fs.rmSync(files.yamlPfad);
  if (fs.existsSync(files.notizenPfad)) fs.renameSync(files.notizenPfad, path.join(dir, FILE_NAMES.en.notes));
}
if (fs.existsSync(to)) fs.rmdirSync(to); // only an empty one can exist here
fs.renameSync(from, to);
console.log(`${work.length} recipes converted → ${to}`);
