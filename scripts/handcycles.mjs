// Collects every handcycle on the wiki for the update form: its maker, page,
// details and a small copy of its picture. Writes src/data/handcycles.json and
// public/handcycles/. Run it again after handcycles are added to the wiki:
//   pnpm handcycles ../TheSciClub/wiki
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { SITE, read, served } from './wiki.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, 'src/data/handcycles.json');
const PICTURES = path.join(ROOT, 'public/handcycles');
const PICTURE = { width: 320, height: 240 };

/** Listed first in the form. Every other maker goes under "Other". By the wiki's ids. */
const FIRST = [
  'top-end',
  'bowhead',
  'reactive-adaptations',
  'lasher',
  'sport-on',
  'maddiline',
  'stricker-handbikes',
  'freedom-ryder',
  'handbikegarage-it',
  'quadrix',
  'tiarrow',
];
const STYLES = {
  'a-atv': 'A-ATV',
  'delta-off-road': 'Delta Off-road',
};
/** "gravity": no motor and no cranks, it only rolls downhill. */
const E_ASSIST = { yes: 'Yes', no: 'No', option: 'Optional', motor: 'Motor only', gravity: 'No' };
/** Pedaled by foot: the form knows them, but doesn't offer them as an organization's handcycles. */
const BY_FOOT = 'recumbent-trike';

const plain = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const title = (id) =>
  STYLES[id] ?? id.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

/** How the maker's name may begin a handcycle's: "Stricker" for Stricker Handbikes. */
function makeOf(maker, names) {
  const words = maker.split(' ');
  const makes = words.map((_, index) => words.slice(0, words.length - index).join(' '));
  const uses = (make) => names.filter((name) => name.toLowerCase().startsWith(`${make.toLowerCase()} `)).length;
  return makes.sort((a, b) => uses(b) - uses(a))[0];
}

/** "Top End Force 3" is Top End's "Force 3". A bare numeral keeps the make: "Varna II". */
function modelOf(name, make) {
  if (!name.toLowerCase().startsWith(`${make.toLowerCase()} `)) return name;
  const model = name.slice(make.length + 1);
  return /^[IVX]+$/.test(model) ? name : model;
}

const fullName = (maker, { name }) => (name.startsWith(`${maker.make} `) ? name : `${maker.make} ${name}`);

const before = new Map(
  JSON.parse(fs.readFileSync(DATA, 'utf8')).flatMap((maker) =>
    maker.handcycles.map((one) => [one.id, { ...one, full: fullName(maker, one) }]),
  ),
);
/** Where the addresses of the wiki's first version lead now. */
const moved = new Map(
  [...fs.readFileSync(served('_redirects'), 'utf8').matchAll(/^\/\S+\/page\/(\S+) \/handcycle\/([\w-]+)/gm)].map(
    ([, from, to]) => [from.toLowerCase(), to],
  ),
);

const names = new Map(read('makers').map(({ slug, name }) => [slug, name]));
const byMaker = Map.groupBy(read('handcycles'), ({ maker }) => maker);
const every = new Set([...byMaker.values()].flat().map(({ slug }) => slug));
const lost = [...before.keys()].filter((id) => !every.has(id) && !every.has(moved.get(id)));
if (lost.length) console.warn(`No longer on the wiki: ${lost.join(', ')}`);

function handcycleOf(one, make) {
  if (one.eAssist && !E_ASSIST[one.eAssist]) throw new Error(`${one.slug}: what is e-assist "${one.eAssist}"?`);
  const known = before.get(one.slug);
  // The models it had on the form before, under other ids: links and the map's data still use those.
  const earlier = [...before.values()].filter(({ id }) => id !== one.slug && moved.get(id) === one.slug);
  const also = [known, ...earlier].filter(Boolean);
  const was = [...new Set([...also.flatMap(({ was = [] }) => was), ...earlier.map(({ id }) => id)])];
  const called = [...new Set(also.flatMap(({ full, called = [] }) => [...called, full]))].filter(
    (name) => plain(name) !== plain(one.name),
  );
  const details = {
    website: one.link,
    price: one.price ?? (one.gone ? 'No longer sold' : undefined),
    eAssist: E_ASSIST[one.eAssist],
    // The wiki only says yes, and the riding surface is part of its style.
    quad: one.quad ? 'Yes' : (known ?? earlier[0])?.quad,
    offRoad: (known ?? earlier[0])?.offRoad,
    suspension: one.suspension ? 'Yes' : (known ?? earlier[0])?.suspension,
    style: title(one.style),
    weight: one.specs?.Weight,
    maxRider: one.specs?.['Max rider weight'],
    about: one.about,
  };
  return {
    id: one.slug,
    name: modelOf(one.name, make),
    wiki: `${SITE}/handcycle/${one.slug}`,
    ...Object.fromEntries(Object.entries(details).filter(([, value]) => value)),
    ...(one.style === BY_FOOT && one.specs?.['Pedaled with'] ? { byFoot: true } : {}),
    ...(was.length ? { was } : {}),
    ...(called.length ? { called } : {}),
    picture: `/handcycles/${one.slug}.webp`,
  };
}

fs.rmSync(PICTURES, { recursive: true, force: true });
fs.mkdirSync(PICTURES, { recursive: true });
const makers = [];
for (const [id, handcycles] of byMaker) {
  const name = names.get(id);
  if (!name) throw new Error(`No maker "${id}" on the wiki`);
  const make = makeOf(name, handcycles.map((one) => one.name));
  for (const { slug, picture } of handcycles)
    await sharp(served(picture), { failOn: 'none' })
      .rotate()
      .flatten({ background: '#fff' })
      .resize({ ...PICTURE, fit: 'contain', background: '#fff' })
      .webp({ quality: 74 })
      .toFile(path.join(PICTURES, `${slug}.webp`));
  makers.push({
    id,
    name,
    make,
    wiki: `${SITE}/maker/${id}`,
    ...(FIRST.includes(id) ? { first: true } : {}),
    handcycles: handcycles
      .map((one) => handcycleOf(one, make))
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })),
  });
}
const missing = FIRST.filter((id) => !byMaker.has(id));
if (missing.length) throw new Error(`Not on the wiki: ${missing.join(', ')}`);

const rank = ({ id }) => (FIRST.includes(id) ? FIRST.indexOf(id) : FIRST.length);
makers.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
fs.writeFileSync(DATA, `${JSON.stringify(makers, null, 1)}\n`);
console.log(`${every.size} handcycles by ${makers.length} makers`);
