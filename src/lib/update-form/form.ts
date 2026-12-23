/**
 * Runs src/pages/update.astro. ?org=ORG-012 or ?handcycle=bowhead-rx opens it on that one,
 * ?name=... on an organization that it doesn't know, with its ?org=... if it has one. With #photos
 * it starts there. ?org=ORG-012&item=Bowhead+RX asks only for photos of that one there.
 */
import organizations from '../../data/handcycle-map.json';
import more from '../../data/more-organizations.json';
import details from '../../data/organization-details.json';
import type { Organization } from '../handcycle-map/places';
import { asker } from './asks';
import { MAKERS, fullName, handcyclesOf } from './catalog';
import { type Photo, photos } from './photos';
import { picker } from './picker';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type About = 'Organization' | 'Handcycle';
type Values = Record<string, string | boolean>;

/** What scripts/update-form.gs gets. */
interface Update {
  about: About;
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
  /** What the photos show: one name for all of them, or a line for each in their order. */
  photosOf?: string;
  note: string;
  by: string;
  email: string;
  trap: string;
}

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = get<HTMLFormElement>('update');
/** With the class only-photos it asks for nothing else. */
const page = form.closest('.page') as HTMLElement;
const which = get<HTMLInputElement>('which');
const whichList = get<HTMLUListElement>('which-list');
const finish = get('finish');
const problem = get('problem');
const send = get<HTMLButtonElement>('send');
const after = get('after');
const sections = {
  Organization: form.querySelector<HTMLElement>('[data-about="Organization"]') as HTMLElement,
  Handcycle: form.querySelector<HTMLElement>('[data-about="Handcycle"]') as HTMLElement,
};

/** What is being updated on each side of the form, as it was when it was chosen. */
interface Subject {
  id?: string;
  wiki?: string;
  before: Values;
  handcycles: string[];
}
const subjects: Partial<Record<About, Subject>> = {};
const about = () => new FormData(form).get('about') as About;

const TYPES = {
  program: 'Handcycling program',
  maker: 'Handcycle maker',
  equipment: 'Maker of other adaptive equipment',
  other: 'Other adaptive program or place',
};
/** On the map, or only on the wiki: then all that is known is here, and `type` can be another kind. */
type Known = Omit<Organization, 'type'> & { type: keyof typeof TYPES; social?: string; prices?: string; page?: string };
const ORGANIZATIONS = [...(organizations as Known[]), ...(more as Known[])]
  .map((organization) => {
    const { name, city, region, country } = organization;
    const place = [city, region, country === 'USA' ? '' : country].filter(Boolean).join(', ');
    return { organization, place, find: `${name} ${place}`.toLowerCase() };
  })
  .sort((a, b) => a.organization.name.localeCompare(b.organization.name));

const asks = asker({ eAssist: get<HTMLInputElement>('o-eAssist'), quads: get<HTMLInputElement>('o-quads') }, () =>
  handcycles.chosen(),
);
const handcycles = picker(get('handcycles'), asks.write, asks.ask);
const handcycle = picker(get('handcycle'), () => {
  const [name] = handcycle.chosen();
  if (name) editHandcycle(name);
});

const pictures = photos(get('photos'));
const mayUse = get<HTMLInputElement>('may-use');
// The names to choose from for a photo, as they are now.
get('photos').addEventListener('focusin', () => {
  const others = get<HTMLInputElement>('o-others').value.split(',');
  const names = about() === 'Organization' ? [...handcycles.chosen(), ...others] : [];
  get('photos-of-list').replaceChildren(
    ...names.filter((name) => name.trim()).map((name) => new Option('', name.trim())),
  );
});

const fieldsOf = (kind: About) => [...sections[kind].querySelectorAll<Field>('[data-label][name]')];
const valueOf = (field: Field) =>
  field instanceof HTMLInputElement && field.type === 'checkbox' ? field.checked : field.value.trim();

/** Fills in one side of the form and remembers it, to send only what is changed after. */
function start(kind: About, subject: Omit<Subject, 'before'>, values: Values, say: string) {
  for (const field of fieldsOf(kind)) {
    const value = values[field.name] ?? '';
    if (field instanceof HTMLInputElement && field.type === 'checkbox') field.checked = value === true;
    else field.value = String(value);
    field.removeAttribute('aria-invalid');
  }
  // Photos are of the one they were added for.
  pictures.clear();
  if (kind === 'Organization') {
    asks.start(subject.handcycles);
    handcycles.choose(subject.handcycles);
  }
  const before = Object.fromEntries(fieldsOf(kind).map((field) => [field.name, valueOf(field)]));
  subjects[kind] = { ...subject, before };
  const found = sections[kind].querySelector('.found');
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
  for (const [name, section] of Object.entries(sections)) section.hidden = name !== kind;
  for (const name of ['Organization', 'Handcycle'] as const) {
    const rest = sections[name].querySelector<HTMLElement>('.rest');
    if (rest) rest.hidden = !subjects[name];
  }
  finish.hidden = !subjects[kind];
  problem.hidden = true;
}

const CHANGE_WHAT_IS_WRONG = 'Here is what we have. Change what’s wrong and add what’s missing.';

function editOrganization(organization: Known) {
  const { listed, others } = handcyclesOf(organization);
  const { id, name, wiki, type } = organization;
  which.value = name;
  start(
    'Organization',
    { id, wiki, handcycles: listed },
    {
      social: organization.social ?? '',
      prices: organization.prices ?? '',
      page: organization.page ?? '',
      ...(details as Record<string, Values>)[id],
      name,
      type: TYPES[type],
      website: organization.website ?? '',
      phone: organization.phone ?? '',
      street: organization.street ?? '',
      city: organization.city ?? '',
      region: organization.region ?? '',
      country: organization.country ?? '',
      description: [organization.cycling, organization.about].filter(Boolean).join('\n\n'),
      others: others.join(', '),
      lessons: organization.offers?.includes('lessons') ?? false,
      rentals: organization.offers?.includes('rentals') ?? false,
      events: organization.offers?.includes('events') ?? false,
    },
    CHANGE_WHAT_IS_WRONG,
  );
}

function newOrganization(name: string, say = 'A new organization. Fill in what you know.') {
  which.value = name;
  start('Organization', { handcycles: [] }, {}, say);
  // After `start`, so that its name counts as a change.
  get<HTMLInputElement>('o-name').value = name;
}

function editHandcycle(name: string) {
  for (const maker of MAKERS) {
    const one = maker.handcycles.find((handcycle) => fullName(maker, handcycle) === name);
    if (!one) continue;
    const { id, wiki, name: model, about: description = '', picture: _, ...details } = one;
    start(
      'Handcycle',
      { id, wiki, handcycles: [] },
      { ...details, maker: maker.name, model, description },
      CHANGE_WHAT_IS_WRONG,
    );
  }
}

// ---- Which organization ----

let at = -1;
const options = () => [...whichList.querySelectorAll<HTMLElement>('[role="option"]')];

function mark(index: number) {
  at = index;
  for (const [i, option] of options().entries()) option.setAttribute('aria-selected', String(i === at));
  const option = options()[at];
  option?.scrollIntoView({ block: 'nearest' });
  if (option) which.setAttribute('aria-activedescendant', option.id);
  else which.removeAttribute('aria-activedescendant');
}

function closeList() {
  whichList.hidden = true;
  which.setAttribute('aria-expanded', 'false');
  mark(-1);
}

function option(label: string, place: string, choose: () => void) {
  const item = document.createElement('li');
  item.id = `which-${whichList.childElementCount}`;
  item.setAttribute('role', 'option');
  item.append(label);
  if (place) {
    const small = document.createElement('small');
    small.textContent = place;
    item.append(small);
  }
  // Not a press: the field must not lose focus first.
  item.addEventListener('mousedown', (event) => event.preventDefault());
  item.addEventListener('click', () => {
    choose();
    closeList();
  });
  whichList.append(item);
  return item;
}

function suggest(typed = which.value.trim()) {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  whichList.replaceChildren();
  for (const { organization, place, find } of ORGANIZATIONS)
    if (words.every((word) => find.includes(word)))
      option(organization.name, place, () => editOrganization(organization));
  option(typed ? `Add “${typed}” as a new one` : 'Add one that isn’t listed', '', () =>
    newOrganization(typed),
  ).classList.add('new');
  whichList.hidden = false;
  whichList.scrollTop = 0;
  which.setAttribute('aria-expanded', 'true');
  mark(-1);
}

which.addEventListener('input', () => suggest());
// Opened on a chosen one, the list shows them all again.
which.addEventListener('click', () => {
  which.select();
  suggest(subjects.Organization ? '' : which.value.trim());
});
which.addEventListener('blur', closeList);
which.addEventListener('keydown', (event) => {
  const count = options().length;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (whichList.hidden) suggest(subjects.Organization ? '' : which.value.trim());
    else if (event.key === 'ArrowDown') mark((at + 1) % count);
    else mark(at <= 0 ? count - 1 : at - 1);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (!whichList.hidden) options()[Math.max(at, 0)]?.click();
  } else if (event.key === 'Escape') closeList();
});

for (const radio of form.querySelectorAll('[name="about"]')) radio.addEventListener('change', show);
get('new-handcycle').addEventListener('click', () => {
  handcycle.choose([]);
  handcycle.close();
  start('Handcycle', { handcycles: [] }, {}, 'A new handcycle. Fill in what you know.');
  get('h-maker').focus();
});

// ---- Sending ----

const said = (value: string | boolean | undefined) =>
  typeof value === 'boolean' ? (value ? 'Yes' : 'No') : (value ?? '');

/** The script puts this in one cell of the sheet. */
function shown(added: Photo[]) {
  const names = added.map((photo) => photo.of);
  return new Set(names).size > 1 ? names.map((name) => name || '(not said)').join('\n') : (names[0] ?? '');
}

function collect(kind: About, subject: Subject, added: Photo[]): Update {
  const { id, wiki, before } = subject;
  const changes = fieldsOf(kind).flatMap((field) => {
    const from = before[field.name];
    const to = valueOf(field);
    return from === to
      ? []
      : [{ field: field.dataset.label ?? field.name, from: id ? said(from) : '', to: said(to) }];
  });
  const value = (name: string) => get<HTMLInputElement>(name).value.trim();
  const now = handcycles.chosen();
  const name = kind === 'Organization' ? value('o-name') : `${value('h-maker')} ${value('h-model')}`;
  return {
    about: kind,
    ...(id ? { id } : {}),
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
        }
      : {}),
    ...(added.length ? { photos: added, mayUse: mayUse.checked, credit: value('credit'), photosOf: shown(added) } : {}),
    note: value('note'),
    by: value('by'),
    email: value('email'),
    trap: value('trap'),
  };
}

function complain(text: string, field?: HTMLElement) {
  problem.textContent = text;
  problem.hidden = false;
  field?.focus();
}

/** The same in words, for an e-mail. */
const written = (update: Update) =>
  [
    `${update.about}: ${update.name} (${update.id ?? 'new'})`,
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
    ...(update.by || update.email ? [`From: ${[update.by, update.email].filter(Boolean).join(', ')}`] : []),
  ].join('\n');

function finished(title: string, say: string, byEmail?: Update) {
  const heading = after.querySelector('h2') as HTMLElement;
  heading.textContent = title;
  (after.querySelector('.say') as HTMLElement).textContent = say;
  (after.querySelector('.by-email') as HTMLElement).hidden = !byEmail;
  get('again').textContent = byEmail ? 'Back to the form' : 'Send another update';
  if (byEmail) {
    const text = written(byEmail);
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

// What was wrong may be right now.
form.addEventListener('input', () => (problem.hidden = true));

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const kind = about();
  const subject = subjects[kind];
  if (!subject || send.disabled) return;
  problem.hidden = true;
  const checked = [...fieldsOf(kind), get<HTMLInputElement>('email')];
  for (const field of checked) {
    // "example.org" is a fine website: it only lacks its https://.
    if (field instanceof HTMLInputElement && field.type === 'url' && /^[^\s:/]+\.[^\s]+$/.test(field.value.trim()))
      field.value = `https://${field.value.trim()}`;
    if (field.validity.valid) field.removeAttribute('aria-invalid');
    else field.setAttribute('aria-invalid', 'true');
  }
  const wrong = checked.find((field) => !field.validity.valid);
  if (wrong) {
    const label = wrong.labels?.[0]?.textContent?.trim() ?? '';
    return complain(
      wrong.validity.valueMissing ? `Please fill in “${label}”.` : `Please check “${label}”.`,
      wrong,
    );
  }
  const added = await pictures.chosen();
  if (added.length && !mayUse.checked)
    return complain('Please tick the box that says we may show the photos, or take the photos out.', mayUse);
  const update = collect(kind, subject, added);
  const { added: more = [], removed = [] } = update.handcycles ?? {};
  if (!update.changes.length && !more.length && !removed.length && !added.length && !update.note)
    return complain(
      page.classList.contains('only-photos') ? 'Please add a photo first.' : 'Nothing is different yet. Change something above, add a photo, or write us a note.',
    );

  const endpoint = form.dataset.endpoint;
  if (!endpoint)
    return finished('One more step', 'Please e-mail us your update. We’ve written it for you.', update);
  send.disabled = true;
  send.textContent = added.length ? 'Sending the photos…' : 'Sending…';
  try {
    // As plain text: Apps Script cannot answer the question browsers ask before sending JSON.
    const response = await fetch(endpoint, { method: 'POST', body: JSON.stringify(update) });
    const answer = (await response.json()) as { ok?: boolean };
    if (!response.ok || !answer.ok) throw new Error('Not saved');
    finished('Thank you!', page.classList.contains('only-photos')
        ? 'We got your photos and will check them soon.'
        : `We got your update about ${update.name} and will check it soon.`);
    get<HTMLTextAreaElement>('note').value = '';
    pictures.clear();
    if (page.classList.contains('only-photos')) {
      pictures.of(update.photosOf ?? '');
      get('again').textContent = 'Send more photos of it';
      return;
    }
    delete subjects[kind];
    which.value = '';
    handcycle.choose([]);
  } catch {
    finished('That didn’t go through', added.length
        ? 'Your update isn’t lost. Please e-mail it to us instead, and attach your photos.'
        : 'Your update isn’t lost. Please e-mail it to us instead.', update);
  } finally {
    send.disabled = false;
    send.textContent = page.classList.contains('only-photos') ? 'Send photos' : 'Send update';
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

/** Leaves only the photos, for people who were asked for some of one thing there. */
function onlyPhotos(item: string) {
  const name = get<HTMLInputElement>('o-name').value;
  page.classList.add('only-photos');
  get('photos-title').textContent = `Photos of the ${item} at ${name}`;
  pictures.of(item);
  // One that is not on the map has nothing else here to change.
  get('all').hidden = !organization;
  get('all').textContent = `Update something else about ${name}`;
  send.textContent = 'Send photos';
}

function everything() {
  page.classList.remove('only-photos');
  get('photos-title').textContent = 'Photos';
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
const organization = ORGANIZATIONS.find((one) => one.organization.id === asked.get('org'));
if (organization) editOrganization(organization.organization);
const named = asked.get('name');
const item = asked.get('item')?.trim().slice(0, 120);
const id = asked.get('org');
if (named && !organization && id && /^[\w-]{1,60}$/.test(id)) {
  which.value = named.slice(0, 200);
  start('Organization', { id, handcycles: [] }, { name: which.value }, 'We don’t have its details here yet. Fill in what you know.');
} else if (named && !organization) newOrganization(named, 'It isn’t on our map yet. Fill in what you know.');
const wanted = asked.get('handcycle');
if (wanted || asked.has('handcycles'))
  (form.querySelector('[value="Handcycle"]') as HTMLInputElement).checked = true;
for (const maker of MAKERS)
  for (const one of maker.handcycles)
    if (one.id === wanted) {
      handcycle.choose([fullName(maker, one)]);
      editHandcycle(fullName(maker, one));
    }
show();
if (item && subjects.Organization) onlyPhotos(item);
// Hidden until now, so the browser could not go there itself.
if (location.hash === '#photos') get('photos').scrollIntoView({ behavior: 'instant' });
