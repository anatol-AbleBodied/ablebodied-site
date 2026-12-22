// Collects every handcycle on wiki.ablebodied.org's Handcycle Manufacturers
// shelf for the update form: its maker, page, details and a small copy of its
// picture. Writes src/data/handcycles.json and public/handcycles/.
// Run it again after handcycles are added to the wiki: pnpm handcycles
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { each, get, read, text } from './wiki.mjs';

const WIKI = 'https://wiki.ablebodied.org';
const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, 'src/data/handcycles.json');
const PICTURES = path.join(ROOT, 'public/handcycles');
const PICTURE = { width: 320, height: 240 };

/** The wiki's first manufacturers, listed first in the form. Every other goes under "Other". */
const FIRST = [
  'Top End',
  'Bowhead',
  'Reactive Adaptations',
  'Lasher',
  'Sport-On',
  'Maddiline',
  'Stricker Handbikes',
  'Freedom Ryder',
  'HandBikeGarage.it',
  'Quadrix',
  'Ti Arrow',
];

/** Rows of a page's Details table, and what the form calls them. */
const DETAILS = {
  'Product Page': 'website',
  Price: 'price',
  'Has e-assist': 'eAssist',
  'Quad options': 'quad',
  'Quad/Tetra': 'quad',
  'Off-road': 'offRoad',
  Suspension: 'suspension',
  Style: 'style',
  Weight: 'weight',
  'Max rider weight': 'maxRider',
};

const links = (html, pattern) => [...new Set([...html.matchAll(pattern)].map(([, slug]) => slug))];
const heading = (html) => text(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]);

function parse(html, wiki) {
  const from = html.indexOf('id="bkmrk-page-title"');
  const body = html.slice(html.lastIndexOf('<h1', from), html.indexOf('component="pointer"', from));
  const handcycle = { name: heading(body), wiki };
  const table = body.match(/Details:[\s\S]*?<table[\s\S]*?<\/table>/)?.[0] ?? '';
  for (const [row] of table.matchAll(/<tr[\s\S]*?<\/tr>/g)) {
    const [label, value] = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, cell]) => cell);
    const field = DETAILS[text(label)];
    if (!field || value === undefined) continue;
    const said = field === 'website' ? text(value.match(/href="([^"]+)"/)?.[1]) : text(value);
    // Some pages have "UNKNOWN+" for a price, or "Not known yet. Update" with a link to the form.
    if (said && !/^(UNKNOWN|Not known)/.test(said)) handcycle[field] = said === '✓' ? 'Yes' : said;
  }
  const paragraphs = body.slice(0, body.indexOf('Details:')).match(/<p[\s\S]*?<\/p>/g) ?? [];
  handcycle.about = paragraphs.map(text).filter(Boolean).join(' ');
  const picture = body.match(/<img[^>]*\ssrc="([^"]+)"/)?.[1];
  return { handcycle, picture: picture && text(picture) };
}

/** How the maker's name may begin a handcycle's: "Ti Arrow", "TiArrow", "Ti". */
const makesOf = (maker) => [maker, maker.replaceAll(' ', ''), maker.split(' ')[0]];

/** The one its pages use most: "Stricker" for Stricker Handbikes. */
function makeOf(names, maker) {
  const uses = (make) => names.filter((name) => name.startsWith(`${make} `)).length;
  return makesOf(maker).sort((a, b) => uses(b) - uses(a))[0];
}

/** "Quadrix Quadrix Hand's" is Quadrix's "Hand's". A bare numeral keeps the make: "Varna II". */
function modelOf(name, maker) {
  const makes = makesOf(maker);
  let model = name;
  for (;;) {
    const make = makes.find((words) => model.toLowerCase().startsWith(`${words.toLowerCase()} `));
    if (!make) return model;
    const rest = model.slice(make.length + 1);
    if (/^[IVX]+$/.test(rest)) return model;
    model = rest;
  }
}

async function shrink(picture, file) {
  const original = Buffer.from(await (await get(new URL(picture, WIKI))).arrayBuffer());
  await sharp(original, { failOn: 'none' })
    .rotate()
    .flatten({ background: '#fff' })
    .resize({ ...PICTURE, fit: 'contain', background: '#fff' })
    .webp({ quality: 74 })
    .toFile(path.join(PICTURES, file));
}

/** Pages the form knew already: links to it carry their ids. */
const known = new Set(
  JSON.parse(fs.readFileSync(DATA, 'utf8')).flatMap((maker) => maker.handcycles.map(({ id }) => id)),
);
const shelf = await read(`${WIKI}/shelves/handcycle-manufacturers`);
fs.rmSync(PICTURES, { recursive: true, force: true });
fs.mkdirSync(PICTURES, { recursive: true });
const makers = await each(
  links(shelf, /\/books\/([\w-]+)"/g),
  async (book) => {
    const html = await read(`${WIKI}/books/${book}`);
    const name = heading(html);
    const pages = links(html, new RegExp(`/books/${book}/page/([\\w-]+)"`, 'g'));
    const names = [];
    const byModel = new Map();
    for (const page of await each(pages, async (slug) => {
      const wiki = `${WIKI}/books/${book}/page/${slug}`;
      const { handcycle, picture } = parse(await read(wiki), wiki);
      names.push(handcycle.name);
      const model = modelOf(handcycle.name, name);
      return { picture, handcycle: { id: slug.toLowerCase(), ...handcycle, name: model } };
    }, 3)) {
      // Some are on the wiki twice: keep the page the form knew, else the one that says more.
      const other = byModel.get(page.handcycle.name);
      const says = ({ handcycle, picture }) =>
        (known.has(handcycle.id) ? 100 : 0) + Object.keys(handcycle).length + (picture ? 1 : 0);
      if (!other || says(page) > says(other)) byModel.set(page.handcycle.name, page);
    }
    const kept = [...byModel.values()].sort((a, b) =>
      a.handcycle.name.localeCompare(b.handcycle.name, 'en', { numeric: true }),
    );
    for (const { handcycle, picture } of kept) {
      if (!picture) continue;
      await shrink(picture, `${handcycle.id}.webp`);
      handcycle.picture = `/handcycles/${handcycle.id}.webp`;
    }
    return {
      name,
      make: makeOf(names, name),
      wiki: `${WIKI}/books/${book}`,
      ...(FIRST.includes(name) ? { first: true } : {}),
      handcycles: kept.map(({ handcycle }) => handcycle),
    };
  },
  4,
);
const missing = FIRST.filter((name) => !makers.some((maker) => maker.name === name));
if (missing.length) throw new Error(`Not on the wiki's shelf: ${missing.join(', ')}`);

const rank = ({ name }) => (FIRST.includes(name) ? FIRST.indexOf(name) : FIRST.length);
makers.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
fs.writeFileSync(DATA, `${JSON.stringify(makers, null, 1)}\n`);
const all = makers.flatMap((maker) => maker.handcycles);
console.log(
  `${all.length} handcycles by ${makers.length} makers; no picture: ${
    all.filter(({ picture }) => !picture).map(({ name }) => name).join(', ') || 'none'
  }`,
);
