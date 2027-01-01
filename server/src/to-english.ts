/**
 * Converts a collection with German file, folder and field names to English ones:
 *   DATA_DIR=… npx tsx server/src/to-english.ts
 * Stop the server first. A complete English copy is built next to rezepte/ and compared with it;
 * only then does it become recipes/. The untouched originals stay in rezepte-backup-<date>/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parse } from 'yaml';
import { FILE_NAMES, fileLanguage, leseRezeptYaml, yamlToEnglish, type Rezept } from '@mrt/shared';
import { sammlungsSprache } from './store.ts';

const { de, en } = FILE_NAMES;
const exists = (p: string) => !!fs.lstatSync(p, { throwIfNoEntry: false });
const stop = (why: string): never => {
  console.error(`${why}\nNothing was changed.`);
  process.exit(1);
};

/** English text of one recipe file, or an error if anything the app reads would differ. */
function convert(text: string): string {
  const before = leseRezeptYaml(text);
  if (!before.ok) throw new Error(before.fehler.join('; '));
  if (fileLanguage(parse(text)) === 'en') return text;
  const english = yamlToEnglish(text);
  const after = leseRezeptYaml(english);
  if (!after.ok) throw new Error(`would not survive the conversion: ${after.fehler.join('; ')}`);
  const fields = [...new Set([...Object.keys(before.rezept), ...Object.keys(after.rezept)])] as (keyof Rezept)[];
  const different = fields.filter((k) => !isDeepStrictEqual(before.rezept[k], after.rezept[k]));
  if (different.length) throw new Error(`would not survive the conversion, these fields differ: ${different.join(', ')}`);
  return english;
}

if (!process.env.DATA_DIR) stop('Set DATA_DIR to the folder that contains rezepte/.');
const data = path.resolve(process.env.DATA_DIR!);
const from = path.join(data, de.folder);
const to = path.join(data, en.folder);
const copy = path.join(data, '.recipes-converting');
const backup = path.join(data, `${de.folder}-backup-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}`);

let count = 0;
try {
  if (sammlungsSprache(data) === 'en') {
    console.log('Already English, nothing to do.');
    process.exit(0);
  }
  if (!exists(from)) stop(`There is no ${de.folder}/ in ${data}.`);
  if (!fs.lstatSync(from).isDirectory()) stop(`${from} is a link. Set DATA_DIR to the folder it really is in.`);
  if (exists(to) && (!fs.lstatSync(to).isDirectory() || fs.readdirSync(to).some((n) => n !== '.DS_Store'))) stop(`${to} already exists and is not empty.`);

  const problems: string[] = [];
  const work: { name: string; yaml: string }[] = [];
  for (const d of fs.readdirSync(from, { withFileTypes: true })) {
    // the same folders the app lists: no links, nothing hidden
    if (!d.isDirectory() || d.name.startsWith('.')) continue;
    const has = (file: string) => exists(path.join(from, d.name, file));
    if (has(de.recipe) && has(en.recipe)) problems.push(`${d.name}: has both ${de.recipe} and ${en.recipe}, keep only one`);
    else if (has(de.notes) && has(en.notes)) problems.push(`${d.name}: has both ${de.notes} and ${en.notes}, keep only one`);
    else if (has(de.recipe) || has(en.recipe)) {
      try {
        work.push({ name: d.name, yaml: convert(fs.readFileSync(path.join(from, d.name, has(de.recipe) ? de.recipe : en.recipe), 'utf8')) });
      } catch (e) {
        problems.push(`${d.name}: ${(e as Error).message}`);
      }
    }
  }
  if (problems.length) stop(problems.join('\n'));

  fs.rmSync(copy, { recursive: true, force: true }); // left over from an interrupted run
  fs.cpSync(from, copy, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true, mode: fs.constants.COPYFILE_FICLONE });
  for (const { name, yaml } of work) {
    const dir = path.join(copy, name);
    fs.rmSync(path.join(dir, de.recipe), { force: true });
    fs.rmSync(path.join(dir, en.recipe), { force: true });
    fs.writeFileSync(path.join(dir, en.recipe), yaml);
    if (exists(path.join(dir, de.notes))) fs.renameSync(path.join(dir, de.notes), path.join(dir, en.notes));
  }
  count = work.length;
  fs.rmSync(to, { recursive: true, force: true }); // checked above: at most a .DS_Store
} catch (e) {
  fs.rmSync(copy, { recursive: true, force: true });
  stop((e as Error).message);
}
fs.renameSync(copy, to);
try {
  fs.renameSync(from, backup);
} catch (e) {
  fs.rmSync(to, { recursive: true, force: true }); // the copy; the originals are still in rezepte/
  stop((e as Error).message);
}
console.log(`${count} recipes converted → ${to}\nOriginals → ${backup}`);
