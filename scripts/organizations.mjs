// Collects what the organizations' pages on wiki.ablebodied.org say beyond the
// map's data, for the update form to fill in: src/data/organization-details.json.
// Run it again after those pages change: pnpm organizations
import fs from 'node:fs';
import path from 'node:path';
import { each, read, text } from './wiki.mjs';

const DATA = path.resolve(import.meta.dirname, '../src/data');
const organizations = JSON.parse(fs.readFileSync(path.join(DATA, 'handcycle-map.json'), 'utf8'));

/** Rows of a page's Info table, and what the form calls them. `true`: their link, not their words. */
const ROWS = {
  'handcycle webpage': ['page', true],
  'event calendar': ['calendar', true],
  'events calendar': ['calendar', true],
  'sells handcycles': ['sells'],
  'members only': ['members'],
  social: ['social', true],
};
/** Headings, and what the form calls the words below them. */
const SECTIONS = {
  'models with electric assist': 'eAssist',
  'models customized for quadriplegics': 'quads',
  'lesson locations': 'locations',
  'pricing info': 'prices',
  'hours of operation': 'hours',
  'local trails and routes': 'trails',
  'local trails / routes': 'trails',
  'nearby accessible lodging': 'lodging',
  'nearby lodging': 'lodging',
  'other info': 'other',
};

const hrefs = (html) => [...html.matchAll(/href="(https?:[^"]+)"/g)].map(([, href]) => text(href));
/** Words with their line breaks. */
const words = (html) =>
  html
    .split(/<br[^>]*>|<\/(?:p|li|tr|div)>/)
    .map(text)
    .filter(Boolean)
    .join('\n');

function parse(html) {
  const from = html.indexOf('id="bkmrk-page-title"');
  if (from < 0) return {};
  const body = html.slice(from, html.indexOf('component="pointer"', from)).replace(/<\/div>\s*<\/div>\s*<div\s*$/, '');
  const details = {};
  for (const [row] of body.matchAll(/<tr[\s\S]*?<\/tr>/g)) {
    const [label, value] = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, cell]) => cell);
    const [field, linked] = ROWS[text(label).toLowerCase()] ?? [];
    // "Not known yet. Update": the link is to the form.
    if (!field || value === undefined || /^not known/i.test(text(value))) continue;
    const said = linked ? hrefs(value).join('\n') : text(value);
    if (field === 'sells' || field === 'members') {
      if (/^(✓|yes\b)/i.test(said)) details[field] = true;
    } else if (said) details[field] = said;
  }
  for (const [, title, below] of body.matchAll(/<h[2-6][^>]*>([\s\S]*?)<\/h[2-6]>([\s\S]*?)(?=<h[2-6]|$)/g)) {
    const field = SECTIONS[text(title).toLowerCase()];
    if (field && words(below)) details[field] = words(below);
  }
  return details;
}

const found = await each(
  organizations.filter(({ wiki }) => wiki?.includes('/page/')),
  async ({ id, wiki }) => [id, parse(await read(wiki))],
  8,
);
const kept = found.filter(([, details]) => Object.keys(details).length);
fs.writeFileSync(
  path.join(DATA, 'organization-details.json'),
  `${JSON.stringify(Object.fromEntries(kept), null, 1)}\n`,
);
console.log(`${kept.length} of ${found.length} pages say more than the map`);
