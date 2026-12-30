/**
 * Runs src/pages/update.astro. ?org=ORG-012, ?handcycle=bowhead-rx, ?item=Sit-ski (its name),
 * ?grant=kelly-brush or ?camp=stowe-monoski-camp opens it on that one, ?name=... on an organization that the wiki doesn't have. With #photos
 * it starts there. ?org=ORG-012&item=Bowhead+RX asks only for photos of that one there.
 */
import answered from '../../data/answers.json';
import organizations from '../../data/handcycle-map.json';
import more from '../../data/more-organizations.json';
import details from '../../data/organization-details.json';
import offered from '../../data/organization-sports.json';
import type { Organization } from '../handcycle-map/places';
import { asker } from './asks';
import { MAKERS, fullName, handcyclesOf, isIt, onWikiAs } from './catalog';
import { type Entry, combo } from './combo';
import { fill, typedNames } from './equipment';
import { addGrant } from './grants';
import { MOST, type Photo, photos } from './photos';
import { picker } from './picker';
import { type Ride, rides } from './rides';
import { type FromWiki, type Listings, detailsFor, listings as fromWiki, names as wikiNames } from './wiki';
import { OTHERS, SPORTS } from './sports';
import { texts } from './texts';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type About = 'Organization' | 'Handcycle' | 'Item' | 'Grant' | 'Camp';
type Values = Record<string, string | boolean>;

/** What scripts/update-form.gs gets. */
interface Update {
  /** It takes only these two: the others have an id that begins with item-, GRANT- or CAMP-. */
  about: 'Organization' | 'Handcycle';
  kind?: 'Equipment' | 'Grant' | 'Camp';
  /** Absent: a new one. */
  id?: string;
  name: string;
  wiki?: string;
  changes: { field: string; from: string; to: string }[];
  handcycles?: { now: string[]; added: string[]; removed: string[] };
  photos?: Photo[];
  /** They said that we may show the photos. */
  mayUse?: boolean;
  credit?: string;
  /** What they show, to read in the sheet: one line for all of them, or one for each in their order. */
  photosOf?: string;
  /** The same for each, in their order. */
  shown?: Omit<Photo, 'data' | 'width' | 'height'>[];
  sports?: string[];
  rides?: Ride[];
  /** By sport. Cycling's answers are the handcycles, rides and so on. */
  bySport?: Record<string, { equipment: string; link: string; notes: string }>;
  /** "About it" was written in the text editor, as Markdown. */
  aboutIsMarkdown?: true;
  /** What was: the names of the changes, and "Note". */
  markdown?: string[];
  note: string;
  /** Their name with their affiliation, as the sheet has no column for that. */
  by: string;
  affiliation: string;
  email: string;
  trap: string;
}

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = get<HTMLFormElement>('update');
/** With the class only-photos it asks for nothing else. */
const page = form.closest('.page') as HTMLElement;
const which = get<HTMLInputElement>('which');
const getting = get('getting');
const finish = get('finish');
const problem = get('problem');
const send = get<HTMLButtonElement>('send');
const after = get('after');
/** What is asked about one of each, once it is chosen. */
const parts = Object.fromEntries(
  [...form.querySelectorAll<HTMLElement>('[data-part]')].map((part) => [part.dataset.part, part]),
) as Record<About, HTMLElement>;

/** What is being updated on each side of the form, as it was when it was chosen. */
interface Subject {
  id?: string;
  wiki?: string;
  before: Values;
  handcycles: string[];
}
const subjects: Partial<Record<About, Subject>> = {};
/** Equipment has two sets of questions. */
let equipmentIs: 'Handcycle' | 'Item' = 'Handcycle';
const ofForm = () => new FormData(form).get('about') as 'Organization' | 'Equipment' | 'Grant' | 'Camp';
const about = (): About => {
  const now = ofForm();
  return now === 'Equipment' ? equipmentIs : now;
};

const TYPES = {
  program: 'Handcycling program',
  maker: 'Handcycle maker',
  equipment: 'Maker of other adaptive equipment',
  other: 'Other adaptive program or place',
};
/** On the map, or only on the wiki: then all that is known is here, and `type` can be another kind. */
type Known = Omit<Organization, 'type'> & { type: keyof typeof TYPES; social?: string; prices?: string; page?: string };
const entry = (name: string, small: string, find: string, choose: () => void): Entry => ({
  name,
  small,
  find: `${name} ${small} ${find}`.toLowerCase(),
  choose,
});
/** The map's, by id. The wiki has many more. */
const KNOWN = new Map([...(organizations as Known[]), ...(more as Known[])].map((one) => [one.id, one]));
const townOf = ({ city, region, country }: Known) =>
  [city, region, country === 'USA' ? '' : country].filter(Boolean).join(', ');
const toChoose = (all: [id: string, name: string, town: string][]) =>
  all
    .map(([id, name, town]) => entry(name, town, '', () => editOrganization(id, name)))
    .sort((one, other) => one.name.localeCompare(other.name));
/** Until the wiki's list has come, or without it, those of the map. */
let choices = toChoose([...KNOWN.values()].map((one) => [one.id, one.name, townOf(one)]));
let listing: Promise<void> | undefined;
/** Every organization of the wiki, and the places of the map that it has under another's name. */
const loadNames = () =>
  (listing ??= wikiNames().then(
    (all) => {
      const there = new Set(all.map(([id]) => id));
      const others = [...KNOWN.values()].filter(({ id }) => !there.has(id));
      choices = toChoose([...all, ...others.map((one): [string, string, string] => [one.id, one.name, townOf(one)])]);
      organizationList.refresh();
    },
    () => (listing = undefined),
  ));

const asks = asker({ eAssist: get<HTMLInputElement>('o-eAssist'), quads: get<HTMLInputElement>('o-quads') }, () =>
  handcycles.chosen(),
);
const handcycles = picker(
  get('handcycles'),
  () => {
    asks.write();
    pictures.show();
  },
  (name) => [asks.ask(name), pictures.row(name)],
);
/** A handcycle or any other equipment. */
const thing = picker(get('thing'), () => {
  const [name] = thing.chosen();
  if (name) editThing(name);
});

// The ones typed in, that are not in the list.
const others = get<HTMLInputElement>('o-others');
const typed = typedNames(
  others,
  get('others'),
  (name) => handcycles.chosen().includes(name),
  (name) => pictures.row(name),
  (from, to) => pictures.rename(from, to),
);
function showOthers(fresh = false) {
  typed.show(fresh);
  pictures.show();
}
others.addEventListener('input', () => showOthers());

// ---- Sports ----

const sportBoxes = [...get('sports').querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
const sportsField = get<HTMLInputElement>('o-sports');
const sports = () => sportBoxes.filter((box) => box.checked).map((box) => box.value);
const partOf = (sport: string) => form.querySelector<HTMLElement>(`[data-sport="${sport}"]`) as HTMLElement;

function showSports() {
  const now = sports();
  sportsField.value = SPORTS.filter(({ id }) => now.includes(id)).map(({ name }) => name).join(', ');
  for (const { id } of SPORTS) partOf(id).hidden = !now.includes(id);
  pictures.show();
  written.show();
}
get('sports').addEventListener('change', showSports);
const recommended = rides(get('rides'));

/** The equipment of every other sport. Its hidden field has the names, as the answer is kept in words. */
const equipment = OTHERS.map(({ id }) => {
  const field = get<HTMLInputElement>(`o-${id}-equipment`);
  const others = get<HTMLInputElement>(`o-${id}-others`);
  /** Two sports can have the same thing. */
  const key = (name: string) => `${id}: ${name}`;
  const write = () => {
    typed.show();
    field.value = [...new Set([...tiles.chosen(), ...typed.names()])].join(', ');
    pictures.show();
  };
  const tiles = picker(get(`${id}-tiles`), write, (name) => [pictures.row(name, id, key(name))]);
  const typed = typedNames(
    others,
    get(`${id}-typed`),
    (name) => tiles.chosen().includes(name),
    (name) => pictures.row(name, id, key(name)),
    (from, to) => pictures.rename(key(from), key(to), to),
  );
  others.addEventListener('input', write);
  return {
    id,
    keys: () => [...tiles.chosen(), ...typed.names()].map(key),
    /** After the field is filled in. */
    start() {
      tiles.close();
      fill(tiles, others, field.value);
      typed.show(true);
      write();
    },
  };
});

// ---- The texts with an editor, and photos ----

const written = texts(form, () => pictures);
const pictures = photos(
  get('photos'),
  () => {
    const now = sports();
    return [
      ...(now.includes('cycling') ? [...handcycles.chosen(), ...typed.names()] : []),
      ...OTHERS.filter(({ id }) => now.includes(id)).map(({ name }) => name),
      ...equipment.filter(({ id }) => now.includes(id)).flatMap(({ keys }) => keys()),
    ];
  },
  (all) => written.pictures(all),
);
for (const { id, name } of OTHERS) partOf(id).append(pictures.row(name, id));
const mayUse = get<HTMLInputElement>('may-use');
const note = get<HTMLTextAreaElement>('note');
const fieldsOf = (kind: About) => [...parts[kind].querySelectorAll<Field>('[data-label][name]')];
const valueOf = (field: Field) =>
  field instanceof HTMLInputElement && field.type === 'checkbox' ? field.checked : field.value.trim();

/** Fills in one side of the form and remembers it, to send only what is changed after. */
function start(
  kind: About,
  subject: Omit<Subject, 'before'>,
  values: Values,
  say: string,
  known: { sports?: string[]; rides?: Ride[]; markdown?: string[] } = {},
) {
  for (const field of fieldsOf(kind)) {
    const value = values[field.name] ?? '';
    if (field instanceof HTMLInputElement && field.type === 'checkbox') field.checked = value === true;
    else field.value = String(value);
    field.removeAttribute('aria-invalid');
  }
  for (const field of fieldsOf(kind))
    if (field instanceof HTMLTextAreaElement && field.dataset.rich !== undefined)
      written.start(field, known.markdown?.includes(field.name));
  // Photos are of the one they were added for.
  pictures.clear();
  if (kind === 'Organization') {
    asks.start(subject.handcycles);
    handcycles.choose(subject.handcycles);
    showOthers(true);
    for (const one of equipment) one.start();
    for (const box of sportBoxes) box.checked = known.sports?.includes(box.value) ?? false;
    showSports();
    recommended.start(known.rides);
  }
  const before = Object.fromEntries(fieldsOf(kind).map((field) => [field.name, valueOf(field)]));
  subjects[kind] = { ...subject, before };
  const found = parts[kind].querySelector('.found');
  if (found) {
    found.textContent = say;
    if (subject.wiki) {
      const link = document.createElement('a');
      link.href = subject.wiki;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'See its wiki page';
      found.append(' ', link);
    }
  }
  show();
}

function show() {
  const kind = about();
  for (const section of form.querySelectorAll<HTMLElement>('[data-about]')) section.hidden = section.dataset.about !== ofForm();
  for (const [name, part] of Object.entries(parts)) part.hidden = name !== kind || !subjects[kind];
  finish.hidden = !subjects[kind];
  written.show();
  // Nothing of a grant to show.
  get('photos').hidden = kind === 'Grant';
  if (photosAsked) return;
  get('photos-title').textContent = kind === 'Organization' ? 'Other photos' : 'Photos';
  get('photos-say').textContent =
    kind === 'Organization'
      ? 'Such as people riding, the place or an event. For photos of a handcycle, use the button with its name above.'
      : kind === 'Camp'
        ? 'Such as people taking part, or the place.'
        : `Photos of it, and of people ${kind === 'Handcycle' ? 'riding' : 'using'} it, help the most.`;
  problem.hidden = true;
}

const CHANGE_WHAT_IS_WRONG = 'Here is what we have. Change what’s wrong and add what’s missing.';

/** src/data/answers.json, written by the job that applies the answers. */
interface Answered {
  sports?: string[];
  rides?: Ride[];
  bySport?: Record<string, Partial<Record<'equipment' | 'link' | 'notes', string>>>;
  about?: string;
}
/** The text of a handcycle, equipment, grant or camp as it was sent, with its pictures: the wiki's data has only its words. */
const sentText = (id: string): [values: Values, known: { markdown?: string[] }] => {
  const about = (answered as Record<string, Answered>)[id]?.about;
  return about ? [{ description: about }, { markdown: ['description'] }] : [{}, {}];
};

/** What the wiki's page calls the handcycles they have, by their names here: a photo is shown with the one it names. */
const onItsPage = new Map<string, string>();

/** The one asked for last, in case an earlier one's details come after it. */
let wantedId = '';

/** Fills in what the wiki says of it now, with what only the map knows. False: neither knows it. */
async function editOrganization(id: string, name = KNOWN.get(id)?.name ?? '') {
  wantedId = id;
  which.value = name;
  getting.hidden = false;
  const now = await detailsFor(id).catch(() => undefined);
  if (wantedId !== id) return true;
  getting.hidden = true;
  const known = KNOWN.get(id);
  if (!now && !known) return false;
  fillIn(id, known, now);
  return true;
}

function fillIn(id: string, organization: Known | undefined, now: FromWiki | undefined) {
  const { listed, others } = organization ? handcyclesOf(organization) : { listed: [], others: [] };
  onItsPage.clear();
  for (const [name, page] of now?.cycles ?? []) {
    // Of some it has only the maker, or a name that has no tile.
    const known = onWikiAs(page) ?? handcyclesOf({ name: '', type: 'program', handcycles: [name] }).listed[0];
    const tile = known && handcycles.values().includes(known) ? known : undefined;
    if (tile) listed.push(tile);
    else if (!others.includes(name)) others.push(name);
    if (tile && !onItsPage.has(tile)) onItsPage.set(tile, name);
  }
  /** What earlier answers said that the map has no place for. */
  const earlier = (answered as Record<string, Answered>)[id];
  const type = organization?.type;
  const values: Values = {
    ...(organization
      ? {
          social: organization.social ?? '',
          prices: organization.prices ?? '',
          page: organization.page ?? '',
          ...(details as Record<string, Values>)[id],
          name: organization.name,
          website: organization.website ?? '',
          phone: organization.phone ?? '',
          street: organization.street ?? '',
          city: organization.city ?? '',
          region: organization.region ?? '',
          country: organization.country ?? '',
          description: [organization.cycling, organization.about].filter(Boolean).join('\n\n'),
          others: others.join(', '),
        }
      : {}),
    ...now?.values,
    ...(type ? { type: TYPES[type] } : {}),
    // The map's, which has asked them all.
    ...(organization?.offers
      ? Object.fromEntries(['lessons', 'rentals', 'events'].map((one) => [one, organization.offers?.includes(one as 'lessons') ?? false]))
      : {}),
    ...(earlier?.about ? { description: earlier.about } : {}),
    ...Object.fromEntries(
      Object.entries(earlier?.bySport ?? {}).flatMap(([sport, said]) =>
        Object.entries(said).map(([field, value]) => [`${sport}-${field}`, value]),
      ),
    ),
  };
  which.value = String(values.name);
  const sports = now?.sports.length ? now.sports : (offered as Record<string, string[]>)[id];
  start(
    'Organization',
    {
      id,
      wiki: now ? new URL(now.address, form.dataset.wiki).href : organization?.wiki,
      handcycles: [...new Set([...listed, ...(now?.handcycles.flatMap((slug) => onWikiAs(slug) ?? []) ?? [])])],
    },
    values,
    CHANGE_WHAT_IS_WRONG,
    {
      sports: earlier?.sports ?? sports ?? (!type || type === 'other' ? [] : ['cycling']),
      ...(earlier?.rides ? { rides: earlier.rides } : {}),
      // The job that applies the answers keeps these as Markdown.
      markdown: [
        ...(earlier?.about ? ['description'] : []),
        ...Object.keys(earlier?.bySport ?? {}).map((sport) => `${sport}-notes`),
      ],
    },
  );
}

function newOrganization(name: string, say = 'A new organization. Fill in what you know.') {
  wantedId = '';
  onItsPage.clear();
  getting.hidden = true;
  which.value = name;
  start('Organization', { handcycles: [] }, {}, say);
  // After `start`, so that its name counts as a change.
  get<HTMLInputElement>('o-name').value = name;
}

/** Whether it is one. */
function editHandcycle(name: string) {
  for (const maker of MAKERS) {
    const one = maker.handcycles.find((handcycle) => fullName(maker, handcycle) === name);
    if (!one) continue;
    const { id, wiki, name: model, about: description = '', picture: _, was: __, called: ___, ...details } = one;
    const [text, known] = sentText(`handcycle-${id}`);
    start(
      'Handcycle',
      { id, wiki, handcycles: [] },
      { ...details, maker: maker.name, model, description, ...text },
      CHANGE_WHAT_IS_WRONG,
      known,
    );
    return true;
  }
  return false;
}

// ---- Other equipment, grants and camps ----

type Listing = Listings['items'][number];
type Funder = Listings['grants'][number];
type Camp = Listings['camps'][number];
let listings: Listings = { items: [], grants: [], camps: [] };
let loading: Promise<void> | undefined;
/** What the wiki says of them, once. Without it, on a poor connection, new ones can still be added. */
const load = () =>
  (loading ??= fromWiki().then(
    (all) => {
      listings = all;
      funders.refresh();
      camps.refresh();
    },
    () => (loading = undefined),
  ));

const onWiki = (kind: string, id: string) => new URL(`/${kind}/${id}`, form.dataset.wiki).href;

function editItem({ id, values }: Listing) {
  equipmentIs = 'Item';
  const [text, known] = sentText(`item-${id}`);
  start('Item', { id: `item-${id}`, wiki: onWiki('item', id), handcycles: [] }, { ...values, ...text }, CHANGE_WHAT_IS_WRONG, known);
}

async function editThing(name: string) {
  equipmentIs = 'Handcycle';
  if (editHandcycle(name)) return;
  await load();
  // Another was chosen since.
  if (thing.chosen()[0] !== name) return;
  const known = listings.items.find(({ values }) => values.name === name);
  if (known) editItem(known);
  else newItem(name);
}

function newItem(name = '') {
  equipmentIs = 'Item';
  start('Item', { handcycles: [] }, {}, 'New equipment. Fill in what you know.');
  get<HTMLInputElement>('i-name').value = name;
}

const funder = get<HTMLInputElement>('funder');
const grants = get('grants');

function editFunder({ id, values, grants: given }: Funder) {
  funder.value = values.name ?? '';
  grants.replaceChildren();
  const [text, known] = sentText(`GRANT-${id}`);
  const all = Object.assign({}, values, text, ...given.map((grant) => addGrant(grants, grant)));
  start('Grant', { id: `GRANT-${id}`, wiki: onWiki('grant', id), handcycles: [] }, all, CHANGE_WHAT_IS_WRONG, known);
}

function newFunder(name: string) {
  funder.value = name;
  grants.replaceChildren();
  addGrant(grants);
  start('Grant', { handcycles: [] }, {}, 'New here. Fill in what you know about the organization, then its grant.');
  get<HTMLInputElement>('g-name').value = name;
}


const funders = combo(
  funder,
  get('funder-list'),
  () =>
    listings.grants.map((one) =>
      entry(one.values.name ?? '', one.grants.map(({ name }) => name).join(', '), one.values.place ?? '', () =>
        editFunder(one),
      ),
    ),
  newFunder,
  () => subjects.Grant !== undefined,
);
get('new-grant').addEventListener('click', () => {
  // Its empty fields are no change.
  Object.assign(subjects.Grant?.before ?? {}, addGrant(grants));
  grants.lastElementChild?.querySelector('input')?.focus();
});

const camp = get<HTMLInputElement>('camp');
const campSports = [...get('camp-sports').querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
const campDays = [get<HTMLInputElement>('c-from'), get<HTMLInputElement>('c-to')] as const;
const longDay = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });

function startCamp(id: string | undefined, values: Values, say: string, wiki?: string) {
  // Some names have a comma in them, so they are looked for, not split.
  const now = String(values.sports ?? '');
  for (const box of campSports) box.checked = now.includes(box.value);
  const [text, known] = sentText(id ?? '');
  start('Camp', { ...(id ? { id } : {}), ...(wiki ? { wiki } : {}), handcycles: [] }, { ...values, ...text }, say, known);
  campDays[1].min = campDays[0].value;
}
get('camp-sports').addEventListener('change', () => {
  get<HTMLInputElement>('c-sports').value = campSports.filter((box) => box.checked).map((box) => box.value).join(', ');
});
campDays[0].addEventListener('input', () => (campDays[1].min = campDays[0].value));

function editCamp({ id, values, before }: Camp) {
  camp.value = values.name ?? '';
  if (before)
    startCamp(`CAMP-${id}`, values, `The last one we know of was in ${before} 2026. Add the next dates if you know them.`);
  else startCamp(`CAMP-${id}`, values, CHANGE_WHAT_IS_WRONG, onWiki('camp', id));
}

function newCamp(name: string) {
  camp.value = name;
  startCamp(undefined, {}, 'A new camp. Fill in what you know.');
  get<HTMLInputElement>('c-name').value = name;
}

const camps = combo(
  camp,
  get('camp-list'),
  () =>
    listings.camps.map((one) => {
      const { name = '', where = '', from, host = '', sports = '' } = one.values;
      const when = from ? longDay(from) : 'next dates not known';
      return entry(name, `${where} · ${when}`, `${host} ${sports}`, () => editCamp(one));
    }),
  newCamp,
  () => subjects.Camp !== undefined,
);

// ---- Which organization ----

const organizationList = combo(
  which,
  get('which-list'),
  () => choices,
  newOrganization,
  () => subjects.Organization !== undefined,
);
which.addEventListener('focus', loadNames);

for (const radio of form.querySelectorAll('[name="about"]')) 
  radio.addEventListener('change', () => {
    load();
    show();
  });
get('new-item').addEventListener('click', () => {
  thing.choose([]);
  thing.close();
  newItem();
  get('i-name').focus();
});
get('new-handcycle').addEventListener('click', () => {
  thing.choose([]);
  thing.close();
  equipmentIs = 'Handcycle';
  start('Handcycle', { handcycles: [] }, {}, 'A new handcycle. Fill in what you know.');
  get('h-maker').focus();
});

// ---- Sending ----

const said = (value: string | boolean | undefined) =>
  typeof value === 'boolean' ? (value ? 'Yes' : 'No') : (value ?? '');

/** The photos that scripts/update-form.gs takes in one update. */
const AT_ONCE = 8;

async function post(endpoint: string, update: Update) {
  // Only what the script reads of each photo.
  const photos = update.photos?.map(({ data, width, height }) => ({ data, width, height }));
  // As plain text: Apps Script cannot answer the question browsers ask before sending JSON.
  const response = await fetch(endpoint, { method: 'POST', body: JSON.stringify({ ...update, photos }) });
  const answer = (await response.json()) as { ok?: boolean };
  if (!response.ok || !answer.ok) throw new Error('Not saved');
}

/** Some photos, as they are sent. */
function sending(photos: Photo[]) {
  const theirs = about() === 'Organization';
  const shown = photos.map(({ of, description, id, sport, about, in: text }) => ({
    of: theirs && !sport ? (onItsPage.get(of) ?? of) : of,
    description,
    id,
    ...(sport ? { sport } : {}),
    ...(about ? { about, in: text } : {}),
  }));
  const lines = shown.map(({ of, description, in: text }) => [text ? `In “${text}”` : of, description].filter(Boolean).join(': '));
  const photosOf = new Set(lines).size > 1 ? lines.map((line) => line || '(not said)').join('\n') : (lines[0] ?? '');
  return { photos, shown, photosOf };
}

/** Its fields, without those of sports that are not ticked. */
const shownFields = (kind: About) => fieldsOf(kind).filter((field) => !field.closest('[data-sport][hidden]'));

function collect(kind: About, subject: Subject, added: Photo[]): Update {
  const { id, wiki, before } = subject;
  const changes = shownFields(kind).flatMap((field) => {
    const from = before[field.name];
    const to = valueOf(field);
    return from === to
      ? []
      : [{ field: field.dataset.label ?? field.name, from: id ? said(from) : '', to: said(to) }];
  });
  const value = (name: string) => get<HTMLInputElement>(name).value.trim();
  const offers = sports();
  const now = offers.includes('cycling') ? handcycles.chosen() : subject.handcycles;
  const others = OTHERS.filter(({ id }) => offers.includes(id));
  const name = {
    Organization: () => value('o-name'),
    Handcycle: () => `${value('h-maker')} ${value('h-model')}`.trim(),
    Item: () => value('i-name'),
    Grant: () => value('g-name'),
    Camp: () => value('c-name'),
  }[kind]();
  const markdown = written.markdown().map((field) => field.dataset.label ?? '');
  const sentId = id ?? { Organization: undefined, Handcycle: undefined, Item: 'item-NEW', Grant: 'GRANT-NEW', Camp: 'CAMP-NEW' }[kind];
  return {
    about: kind === 'Handcycle' || kind === 'Item' ? 'Handcycle' : 'Organization',
    ...(kind === 'Item' ? { kind: 'Equipment' as const } : kind === 'Grant' || kind === 'Camp' ? { kind } : {}),
    ...(sentId ? { id: sentId } : {}),
    name,
    ...(wiki ? { wiki } : {}),
    changes,
    ...(kind === 'Organization'
      ? {
          handcycles: {
            now,
            added: now.filter((one) => !subject.handcycles.includes(one)),
            removed: subject.handcycles.filter((one) => !now.includes(one)),
          },
          sports: offers,
          rides: offers.includes('cycling') ? recommended.now() : [],
          bySport: Object.fromEntries(
            others.map(({ id }) => [
              id,
              { equipment: value(`o-${id}-equipment`), link: value(`o-${id}-link`), notes: value(`o-${id}-notes`) },
            ]),
          ),
          ...(markdown.includes('About') ? { aboutIsMarkdown: true as const } : {}),
        }
      : {}),
    ...(markdown.length ? { markdown } : {}),
    ...(added.length ? { ...sending(added), mayUse: mayUse.checked, credit: value('credit') } : {}),
    note: note.value.trim(),
    by: `${value('by')} (${affiliation.value === 'None' ? 'no affiliation' : affiliated()})`,
    affiliation: affiliated(),
    email: value('email'),
    trap: value('trap'),
  };
}

// ---- About you ----

const affiliation = get<HTMLSelectElement>('affiliation');
const otherAffiliation = get<HTMLInputElement>('affiliation-other');
const aboutYou = [get<HTMLInputElement>('by'), get<HTMLInputElement>('email'), affiliation, otherAffiliation];
const affiliated = () => (affiliation.value === 'Other' ? otherAffiliation.value.trim() : affiliation.value);
function askOther() {
  otherAffiliation.required = affiliation.value === 'Other';
  get('other-affiliation').hidden = !otherAffiliation.required;
}
affiliation.addEventListener('change', askOther);
askOther();

/** Set while the form asks for photos only. */
let photosAsked: Asked | undefined;

function complain(text: string, field?: HTMLElement) {
  problem.textContent = text;
  problem.hidden = false;
  field?.focus();
}

/** The same in words, for an e-mail. */
const inWords = (update: Update) =>
  [
    `${update.kind ?? update.about}: ${update.name} (${update.id ?? 'new'})`,
    ...update.changes.map(({ field, from, to }) => `${field}: ${from ? `${from} → ` : ''}${to || '(remove)'}`),
    ...(update.handcycles?.added.length ? [`Handcycles added: ${update.handcycles.added.join(', ')}`] : []),
    ...(update.handcycles?.removed.length
      ? [`Handcycles removed: ${update.handcycles.removed.join(', ')}`]
      : []),
    ...(update.photos ? [`Photos: ${update.photos.length}, please attach them to this e-mail`] : []),
    ...(update.photosOf ? [`They show: ${update.photosOf.replaceAll('\n', ', ')}`] : []),
    ...(update.credit ? [`Photo credit: ${update.credit}`] : []),
    ...(update.photos ? ['The photos may be shown on the wiki and websites: Yes'] : []),
    ...(update.note ? [`Note: ${update.note}`] : []),
    `From: ${update.by}, ${update.email}`,
  ].join('\n');

function finished(title: string, say: string, byEmail?: Update) {
  const heading = after.querySelector('h2') as HTMLElement;
  heading.textContent = title;
  (after.querySelector('.say') as HTMLElement).textContent = say;
  (after.querySelector('.by-email') as HTMLElement).hidden = !byEmail;
  // Whoever still has to send it has enough to do.
  (after.querySelector('.join') as HTMLElement).hidden = byEmail !== undefined;
  get('again').textContent = byEmail ? 'Back to the form' : 'Send another update';
  if (byEmail) {
    const text = inWords(byEmail);
    (after.querySelector('pre') as HTMLElement).textContent = text;
    const subject = `Wiki update: ${byEmail.name}`;
    get<HTMLAnchorElement>('mail').href =
      `mailto:${form.dataset.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  }
  form.hidden = true;
  after.hidden = false;
  // At once: the page is suddenly shorter, and a smooth scroll from its foot can stop short.
  after.scrollIntoView({ behavior: 'instant' });
  heading.focus({ preventScroll: true });
}

/** The invitation to the club, about what they updated. Its request starts filled in. */
function invite(kind: About, { name, email }: Update) {
  const typed = (id: string) => get<HTMLInputElement>(id).value.trim();
  // Of equipment, its maker; of a camp, who runs it.
  const whose =
    { Organization: name, Grant: name, Handcycle: typed('h-maker'), Item: typed('i-maker'), Camp: typed('c-host') }[kind] || name;
  for (const one of after.querySelectorAll('[data-what]')) one.textContent = name;
  for (const one of after.querySelectorAll('[data-whose]')) one.textContent = whose;
  const words = new URLSearchParams({
    name: typed('by').slice(0, 100),
    email,
    note: `I just updated ${name.slice(0, 200)} on the Able Bodied wiki and am requesting an invite into the club.`,
  });
  // After the #, which goes to no server, and not in the link itself, which Google Analytics would record.
  get('invite').onclick = (event) => {
    event.preventDefault();
    window.open(`${get<HTMLAnchorElement>('invite').href}#${words}`, '_blank', 'noopener');
    counted('request_invite', { source: 'update_form', about: kind });
  };
}

/** Counts it where visits are counted (Base.astro). Never anything about the person. */
function counted(..._event: [name: string, details: Record<string, string>]) {
  const { dataLayer } = window as { dataLayer?: unknown[] };
  // Google's tag reads only an `arguments` object.
  (function (..._all: unknown[]) {
    dataLayer?.push(arguments);
  })('event', ..._event);
}

// What was wrong may be right now.
form.addEventListener('input', () => (problem.hidden = true));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const kind = about();
  const subject = subjects[kind];
  if (!subject || send.disabled) return;
  problem.hidden = true;
  if (photosAsked && !(await pictures.chosen()).length) return complain('Please add a photo first.');
  const checked = [
    ...(photosAsked ? [] : shownFields(kind)),
    ...(!photosAsked && kind === 'Organization' && sports().includes('cycling') ? recommended.links() : []),
    ...aboutYou,
  ];
  // Spaces alone are no name.
  for (const field of aboutYou) field.value = field.value.trim();
  for (const field of checked) {
    // "example.org" is a fine website: it only lacks its https://.
    if (field instanceof HTMLInputElement && field.type === 'url' && /^[^\s:/]+\.[^\s]+$/.test(field.value.trim()))
      field.value = `https://${field.value.trim()}`;
    if (field.validity.valid) field.removeAttribute('aria-invalid');
    else field.setAttribute('aria-invalid', 'true');
  }
  recommended.write();
  const wrong = checked.find((field) => !field.validity.valid);
  if (wrong) {
    const label = wrong.labels?.[0]?.textContent?.trim() ?? wrong.getAttribute('aria-label') ?? '';
    return complain(
      wrong.validity.valueMissing ? `Please fill in “${label}”.` : `Please check “${label}”.`,
      wrong,
    );
  }
  const added = (await pictures.chosen()).filter(({ about }) => about || kind !== 'Grant');
  if (added.length && !mayUse.checked)
    return complain('Please tick the box that says we may show the photos, or take the photos out.', mayUse);
  const update = collect(kind, subject, added);
  const { added: more = [], removed = [] } = update.handcycles ?? {};
  if (!update.changes.length && !more.length && !removed.length && !added.length && !update.note)
    return complain(
      'Nothing is different yet. Change something above, add a photo, or write us a note.',
    );

  const endpoint = form.dataset.endpoint;
  if (!endpoint)
    return finished('One more step', 'Please e-mail us your update. We’ve written it for you.', update);
  send.disabled = true;
  send.textContent = added.length ? 'Sending the photos…' : 'Sending…';
  try {
    // More photos than the script takes at once go ahead, each few in a row of their own. The
    // changes go last: when something fails, sending again repeats nothing.
    let left = added;
    while (left.length > AT_ONCE) {
      const some = left.slice(0, AT_ONCE);
      await post(endpoint, {
        ...update,
        changes: [],
        ...(update.handcycles ? { handcycles: { now: [], added: [], removed: [] } } : {}),
        ...sending(some),
        note: 'More photos for the update that follows',
      });
      pictures.sent(some);
      left = left.slice(AT_ONCE);
    }
    await post(endpoint, left.length ? { ...update, ...sending(left) } : update);
    invite(kind, update);
    finished('Thank you!', '');
    // Its page on the wiki, to go back to. What is new has none yet.
    const page = update.wiki?.startsWith('https://') ? document.createElement('a') : undefined;
    if (page && update.wiki) page.href = update.wiki;
    page?.append(update.name);
    (after.querySelector('.say') as HTMLElement).replaceChildren(
      photosAsked ? 'We got your photos for ' : 'We got your update about ',
      page ?? update.name,
      photosAsked ? ' and will check them soon.' : ' and will check it soon.',
    );
    note.value = '';
    written.start(note);
    pictures.clear();
    if (photosAsked) {
      pictures.of(photosAsked.item, photosAsked.sport);
      get('again').textContent = 'Send more photos';
      return;
    }
    delete subjects[kind];
    for (const field of [which, funder, camp]) field.value = '';
    thing.choose([]);
  } catch {
    finished('That didn’t go through', added.length
        ? 'Your update isn’t lost. Please e-mail it to us instead, and attach your photos.'
        : 'Your update isn’t lost. Please e-mail it to us instead.', update);
  } finally {
    send.disabled = false;
    send.textContent = photosAsked ? 'Send photos' : 'Send update';
  }
});

get('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(after.querySelector('pre')?.textContent ?? '');
    get('copy').textContent = 'Copied';
    setTimeout(() => (get('copy').textContent = 'Copy the text instead'), 2000);
  } catch {
    getSelection()?.selectAllChildren(after.querySelector('pre') as HTMLElement);
  }
});
get('again').addEventListener('click', () => {
  after.hidden = true;
  form.hidden = false;
  show();
  form.scrollIntoView();
});

// ---- Only photos of one thing ----

interface Asked {
  title: string;
  hint: string;
  /** What each photo shows, if not simply what the update is about. */
  item: string;
  sport?: string;
  /** What else can be changed here, if anything is known of it. */
  more?: string;
}

/** Leaves only the photos, for people who were asked for some of one thing. */
function onlyPhotos(now: Asked) {
  photosAsked = now;
  page.classList.add('only-photos');
  get('photos-title').textContent = now.title;
  get('photos-hint').textContent = `${now.hint} You can send up to ${MOST} at a time.`;
  pictures.of(now.item, now.sport);
  get('all').hidden = !now.more;
  get('all').textContent = `Add details or correct something about ${now.more}`;
  send.textContent = 'Send photos';
}

function everything() {
  photosAsked = undefined;
  page.classList.remove('only-photos');
  show();
    get('all').hidden = true;
  send.textContent = 'Send update';
}
get('all').addEventListener('click', () => {
  everything();
  form.scrollIntoView({ behavior: 'instant' });
});

// ---- Opening it ----

form.hidden = false;
const asked = new URLSearchParams(location.search);
/** A name in the address, as plain words. */
const inAddress = (key: string) => asked.get(key)?.trim().slice(0, 120) ?? '';
const toPhotos = location.hash === '#photos';
const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ofKind = (kind: ReturnType<typeof ofForm>) =>
  ((form.querySelector(`[name="about"][value="${kind}"]`) as HTMLInputElement).checked = true);
const id = asked.get('org');
const organization = id !== null && /^[\w-]{1,60}$/.test(id) && (await editOrganization(id, inAddress('name') || undefined));
const named = asked.get('name');
const item = inAddress('item');
const wanted = asked.get('handcycle');
if (named && !organization && id && /^[\w-]{1,60}$/.test(id)) {
  which.value = named.slice(0, 200);
  start('Organization', { id, handcycles: [] }, { name: which.value }, 'We don’t have its details here yet. Fill in what you know.');
} else if (named && !organization && !wanted) newOrganization(named, 'It isn’t on our map yet. Fill in what you know.');
if (wanted || asked.has('handcycles') || asked.has('equipment')) ofKind('Equipment');
for (const maker of MAKERS)
  for (const one of maker.handcycles)
    if (isIt(one, wanted)) {
      thing.choose([fullName(maker, one)]);
      editHandcycle(fullName(maker, one));
    }
if (wanted && !toPhotos && !subjects.Handcycle && inAddress('name')) {
  // One that the wiki has and this form doesn't know yet.
  equipmentIs = 'Handcycle';
  start('Handcycle', { id: plain(wanted), handcycles: [] }, { model: inAddress('name') }, 'Tell us what to add or correct.');
}

const maker = inAddress('maker');
if (maker && !subjects.Organization) {
  // The wiki's name for it can be shorter, or longer: "Bowhead" is "Bowhead Corp" here.
  const words = `${plain(maker)}-`;
  const makers = [...KNOWN.values()].filter(({ type }) => type === 'maker' || type === 'equipment');
  const known =
    makers.find(({ name }) => plain(name) === plain(maker)) ??
    makers.find(({ name }) => `${plain(name)}-`.startsWith(words) || words.startsWith(`${plain(name)}-`));
  if (known) await editOrganization(known.id);
  else if (toPhotos) start('Organization', { id: `maker-${plain(maker)}`, handcycles: [] }, { name: maker }, '');
}
show();

const name = get<HTMLInputElement>('o-name').value;
const known = organization ? name : '';
const sport = SPORTS.find(({ id }) => id === asked.get('sport'));
if (subjects.Organization && item)
  onlyPhotos({ title: `Photos of the ${item} at ${name}`, hint: 'Show the actual one they have there, the whole of it if you can.', item, more: known });
else if (subjects.Organization && sport && toPhotos)
  onlyPhotos({
    title: `Photos of ${sport.name.toLowerCase()} at ${name}`,
    hint: 'Such as people taking part, the place or the equipment.',
    item: sport.name,
    sport: sport.id,
    more: known,
  });
else if (maker && toPhotos)
  onlyPhotos({
    title: `Photos of ${name}`,
    hint: 'Such as what they make, and people using it.',
    item: '',
    more: subjects.Organization?.id?.startsWith('maker-') ? '' : name,
  });
else if (wanted && toPhotos && (subjects.Handcycle || inAddress('name'))) {
  const [chosen = ''] = thing.chosen();
  // One that the wiki has and this form doesn't know yet.
  if (!chosen) start('Handcycle', { id: plain(wanted), handcycles: [] }, { model: inAddress('name') }, '');
  onlyPhotos({
    title: `Photos of the ${chosen || inAddress('name')}`,
    hint: 'Of people riding it, if you can, and of the whole of it.',
    item: '',
    more: chosen,
  });
} else if (item && !id) {
  ofKind('Equipment');
  await load();
  const known = listings.items.find(({ values }) => values.name === item);
  if (known) {
    thing.choose([item]);
    editItem(known);
  } else {
    // A kind of equipment, such as a sit-ski, which has a page too.
    equipmentIs = 'Item';
    start('Item', { id: `item-${plain(item)}`, handcycles: [] }, { name: item }, 'Tell us what to add or correct.');
  }
  if (toPhotos)
    onlyPhotos({
      title: `Photos of the ${item}`,
      hint: 'Of people using it, if you can, and of the whole of it.',
      item: '',
      more: known ? `the ${item}` : '',
    });
} else if (asked.has('grant') || asked.has('camp')) {
  ofKind(asked.has('grant') ? 'Grant' : 'Camp');
  show();
  await load();
  const funder = listings.grants.find((one) => one.id === asked.get('grant'));
  const camp = listings.camps.find((one) => one.id === asked.get('camp'));
  if (funder) editFunder(funder);
  else if (camp) editCamp(camp);
}
// Hidden until now, so the browser could not go there itself.
if (toPhotos && !finish.hidden) get('photos').scrollIntoView({ behavior: 'instant' });
