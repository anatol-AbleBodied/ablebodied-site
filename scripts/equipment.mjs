// Collects the wiki's equipment for every sport but cycling, for the update form: the kinds that each
// sport's guide has, the models of each kind, and a small copy of a picture. Writes src/data/equipment.json
// and public/equipment/. Run it again after equipment is added to the wiki:
//   pnpm equipment ../TheSciClub/wiki
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { read, served } from './wiki.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PICTURES = path.join(ROOT, 'public/equipment');
const PICTURE = { width: 320, height: 240 };

/** Ways to take part that need nothing an organization would have. */
const NOT_EQUIPMENT = ['horses/led', 'ice/wheelchair-on-ice', 'running/own-chair', 'swimming/free-swimming'];
/** The guides name some kinds by what people do. No commas: an answer has them between two. */
const CALLED = {
  'beach/push': 'Beach wheelchair pushed by a helper',
  'court/rugby-defense': 'Rugby chair for defense',
  'court/rugby-offense': 'Rugby chair for offense',
  'ice/wheelchair-curling': 'Curling stones and delivery sticks',
  'surf/sit-kite': 'Sit kitesurfing board',
  'surf/wakesurf': 'Wakesurf board',
  'swimming/scuba': 'Scuba gear',
  'swimming/snorkeling': 'Snorkeling gear',
};

fs.rmSync(PICTURES, { recursive: true, force: true });
fs.mkdirSync(PICTURES, { recursive: true });

/** `fills`: a photo that may be cut to fit. A product on a plain background is shown whole. */
async function small(picture, name) {
  if (!picture) return {};
  await sharp(served(picture.src), { failOn: 'none' })
    .rotate()
    .flatten({ background: '#fff' })
    .resize({ ...PICTURE, fit: picture.fills ? 'cover' : 'contain', background: '#fff' })
    .webp({ quality: 70 })
    .toFile(path.join(PICTURES, `${name}.webp`));
  return { picture: `/equipment/${name}.webp` };
}

const makers = new Map(read('makers').map(({ slug, name }) => [slug, name]));
const items = read('items');
const guides = Object.keys(read('guide-index').types)
  .filter((sport) => sport !== 'cycling')
  .map((sport) => read(`guides/${sport}`));
const allTypes = guides.flatMap(({ types }) => types);

async function modelOf(item) {
  return {
    name: item.name,
    maker: makers.get(item.maker) ?? item.madeBy,
    ...(item.gone ? { gone: true } : {}),
    ...(await small(item.pictures?.[0], item.slug)),
  };
}
const models = (sport, type) =>
  Promise.all(
    items
      .filter((item) => item.sport === sport && (type === undefined ? !item.type : item.type === type))
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
      .map(modelOf),
  );

const all = {};
for (const { id: sport, types } of guides) {
  const kinds = [];
  for (const type of types) {
    if (NOT_EQUIPMENT.includes(`${sport}/${type.id}`)) continue;
    const picture =
      type.picture ??
      // The same thing in another sport's guide, or one of its models.
      allTypes.find((other) => other.name === type.name && other.picture)?.picture ??
      items.find((item) => item.sport === sport && item.type === type.id && item.pictures)?.pictures[0];
    kinds.push({
      name: CALLED[`${sport}/${type.id}`] ?? type.name,
      ...(await small(picture, `${sport}-${type.id}`)),
      models: await models(sport, type.id),
    });
  }
  all[sport] = { kinds, other: await models(sport) };
  const names = kinds.flatMap((kind) => [kind.name, ...kind.models.map(({ name }) => name)]);
  if (kinds.some(({ name }) => name.includes(','))) throw new Error(`${sport}: a kind with a comma in its name`);
  if (new Set(names).size !== names.length) throw new Error(`${sport}: two with one name`);
  console.log(`${sport}: ${kinds.length} kinds, ${names.length - kinds.length + all[sport].other.length} models`);
}
fs.writeFileSync(path.join(ROOT, 'src/data/equipment.json'), `${JSON.stringify(all, null, 1)}\n`);
