// Collects what the wiki says about each grant, camp and piece of equipment (handcycles have
// handcycles.mjs), as the update form fills it in: src/data/listings.json. Run it again after these
// change on the wiki:
//   pnpm listings ../TheSciClub/wiki
import fs from 'node:fs';
import path from 'node:path';
import { folder, read } from './wiki.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const FILE = path.join(ROOT, 'src/data/listings.json');
const lines = (items = []) => items.join('\n');
const day = (date) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
/** Without the fields that say nothing. */
const some = (fields) => Object.fromEntries(Object.entries(fields).filter(([, value]) => value));

const grants = read('grants').map(({ id, name, about, website, email, phone, place, tips, grants }) => ({
  id,
  values: some({ name, description: about, website, publicEmail: email, phone, place, tips: lines(tips) }),
  grants: grants.map((grant) =>
    some({
      name: grant.name,
      amount: grant.amount,
      dates: lines([
        ...(grant.windows ?? []).map(({ opens, closes }) => `${day(opens)} to ${day(closes)}`),
        ...(grant.deadlines ?? []).map((last) => `By ${day(last)}`),
        ...(grant.allYear ? ['Open all year'] : []),
        ...(grant.when ? [grant.when] : []),
      ]),
      decision: grant.decision,
      disability: grant.rules.disability,
      lives: grant.rules.lives,
      age: grant.rules.age,
      money: grant.rules.money,
      also: lines(grant.rules.also),
      cannot: lines(grant.cannot),
      prepare: lines(grant.prepare),
      covers: lines(grant.covers),
      not: lines(grant.not),
      paid: grant.paid,
      spend: grant.spend,
      again: grant.again,
      link: grant.link,
    }),
  ),
}));

const sports = fs.readFileSync(path.join(ROOT, 'src/lib/update-form/sports.ts'), 'utf8');
const NAMES = Object.fromEntries(
  [...sports.matchAll(/id: '([\w-]+)', name: '([^']+)'/g)].map(([, id, name]) => [id, name]),
);
/** "1495.0" came from a spreadsheet. */
const money = (cost) =>
  /^\d+(\.\d+)?$/.test(cost ?? '') ? `$${Number(cost).toLocaleString('en-US')}` : cost;
const slugOf = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const listed = JSON.parse(fs.readFileSync(path.join(folder, '../jobs/event-ingest/camps.json'), 'utf8'));
const camps = [
  ...listed.camps.map((camp) => ({
    id: camp.id,
    values: some({
      name: camp.name,
      host: camp.host,
      from: camp.from,
      to: camp.to,
      where: camp.where,
      at: camp.at,
      sports: camp.sports.map((sport) => NAMES[sport]).join(', '),
      cost: money(camp.cost),
      help: camp.help,
      who: lines([...(camp.only ? [camp.only] : []), ...(camp.who ?? [])]),
      plan: lines(camp.plan),
      apply: camp.apply,
      link: camp.link,
      page: camp.page,
      description: camp.about,
    }),
  })),
  // Held before, with no new dates.
  ...listed.before.map(({ name, where, when, link }) => ({
    id: `before-${slugOf(name)}`,
    before: when,
    values: { name, where, link },
  })),
];

const makers = new Map(read('makers').map(({ slug, name }) => [slug, name]));
const kinds = new Map(
  Object.keys(read('guide-index').types)
    .filter((sport) => sport !== 'cycling')
    .flatMap((sport) => read(`guides/${sport}`).types.map(({ id, name }) => [`${sport}/${id}`, name])),
);
const items = read('items').map((item) => {
  const { Weight: weight, 'Max rider weight': maxRider, ...specs } = item.specs ?? {};
  return {
    id: item.slug,
    values: some({
      name: item.name,
      maker: makers.get(item.maker) ?? item.madeBy,
      sport: NAMES[item.sport],
      kind: kinds.get(`${item.sport}/${item.type}`),
      price: item.price,
      weight,
      maxRider,
      specs: lines(Object.entries(specs).map(([name, value]) => `${name}: ${value}`)),
      website: item.link,
      description: item.about,
    }),
  };
});

for (const [what, all] of Object.entries({ grants, camps, items }))
  if (new Set(all.map(({ id }) => id)).size !== all.length) throw new Error(`${what}: two with one id`);
// The form knows a piece of equipment by its name.
if (new Set(items.map(({ values }) => values.name)).size !== items.length)
  throw new Error('Two pieces of equipment with one name');
fs.writeFileSync(FILE, `${JSON.stringify({ grants, camps, items }, null, 1)}\n`);
console.log(`${grants.length} that give grants, ${camps.length} camps, ${items.length} pieces of equipment`);
