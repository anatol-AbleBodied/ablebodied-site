// Reading the wiki's data, for handcycles.mjs and organizations.mjs. The wiki is the `wiki` folder of the
// TheSciClub repository: give a checkout's as the script's argument.
import fs from 'node:fs';
import path from 'node:path';

export const SITE = 'https://wiki.ablebodied.org';
export const folder = process.argv[2];
if (!folder || !fs.existsSync(path.join(folder, 'data/handcycles.json')))
  throw new Error('Give the wiki folder of a TheSciClub checkout, such as: pnpm handcycles ../TheSciClub/wiki');

export const read = (name) => JSON.parse(fs.readFileSync(path.join(folder, 'data', `${name}.json`), 'utf8'));
/** A file that the wiki serves, by its address there. */
export const served = (address) => path.join(folder, 'public', address);
