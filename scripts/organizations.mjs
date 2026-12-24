// Collects what the organizations' pages on the wiki say beyond the map's data,
// for the update form to fill in: src/data/organization-details.json. What the
// wiki has no place for (such as who sells handcycles) stays as it is there.
// Run it again after those pages change: pnpm organizations ../TheSciClub/wiki
import fs from 'node:fs';
import path from 'node:path';
import { read } from './wiki.mjs';

const DATA = path.resolve(import.meta.dirname, '../src/data');
const FILE = path.join(DATA, 'organization-details.json');
const organizations = JSON.parse(fs.readFileSync(path.join(DATA, 'handcycle-map.json'), 'utf8'));
const before = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const pages = read('organization-pages');

const kept = organizations.flatMap(({ id }) => {
  const page = pages[id] ?? {};
  const now = {
    page: page.cycling,
    social: page.social?.map(({ link }) => link).join('\n'),
    prices: page.cost,
    hours: page.hours?.join('\n'),
  };
  const details = { ...before[id], ...Object.fromEntries(Object.entries(now).filter(([, value]) => value)) };
  return Object.keys(details).length ? [[id, details]] : [];
});
fs.writeFileSync(FILE, `${JSON.stringify(Object.fromEntries(kept), null, 1)}\n`);
console.log(`${kept.length} of ${organizations.length} organizations have more than the map says`);
