/**
 * Runs src/pages/update.astro. ?org=ORG-012 or ?handcycle=bowhead-rx opens it on that one,
 * ?name=... on an organization that is on the wiki but not on the map, ?grant=kelly-brush on one
 * that gives grants.
 */
import organizations from '../../data/handcycle-map.json';
import details from '../../data/organization-details.json';
import type { Organization } from '../handcycle-map/places';
import { asker } from './asks';
import { MAKERS, fullName, handcyclesOf } from './catalog';
import { FUNDERS, addGrant } from './grants';
import { picker } from './picker';

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type About = 'Organization' | 'Handcycle' | 'Grant';
type Values = Record<string, string | boolean>;

/** What scripts/update-form.gs gets. */
interface Update {
  /** One that gives grants is an organization there, with an id that begins with GRANT-. */
  about: 'Organization' | 'Handcycle';
  /** Absent: a new one. */
  id?: string;
  name: string;
  wiki?: string;
  changes: { field: string; from: string; to: string }[];
  handcycles?: { now: string[]; added: string[]; removed: string[] };
  note: string;
  by: string;
  email: string;
  trap: string;
}

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const form = get<HTMLFormElement>('update');
const which = get<HTMLInputElement>('which');
const whichList = get<HTMLUListElement>('which-list');
const finish = get('finish');
const problem = get('problem');
const send = get<HTMLButtonElement>('send');
const after = get('after');
const sections = {
  Organization: form.querySelector<HTMLElement>('[data-about="Organization"]') as HTMLElement,
  Handcycle: form.querySelector<HTMLElement>('[data-about="Handcycle"]') as HTMLElement,
  Grant: form.querySelector<HTMLElement>('[data-about="Grant"]') as HTMLElement,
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
};
const ORGANIZATIONS = (organizations as Organization[])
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
  for (const name of ['Organization', 'Handcycle', 'Grant'] as const) {
    const rest = sections[name].querySelector<HTMLElement>('.rest');
    if (rest) rest.hidden = !subjects[name];
  }
  finish.hidden = !subjects[kind];
  problem.hidden = true;
}

const CHANGE_WHAT_IS_WRONG = 'Here is what we have. Change what’s wrong and add what’s missing.';

function editOrganization(organization: Organization) {
  const { listed, others } = handcyclesOf(organization);
  const { id, name, wiki, type } = organization;
  which.value = name;
  start(
    'Organization',
    { id, wiki, handcycles: listed },
    {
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

// ---- Organizations that give grants ----

const funder = get<HTMLSelectElement>('funder');
const grants = get('grants');
const NEW_FUNDER = 'new';

function editFunder(id: string) {
  const one = FUNDERS.find((other) => other.id === id);
  funder.value = one ? id : NEW_FUNDER;
  grants.replaceChildren();
  if (one) {
    const { name, about: description, website, email = '', phone = '', place = '', tips = [] } = one;
    const values = Object.assign({}, ...one.grants.map((grant) => addGrant(grants, grant)));
    start(
      'Grant',
      { id: `GRANT-${id}`, handcycles: [] },
      { ...values, name, description, website, publicEmail: email, phone, place, tips: tips.join('\n') },
      CHANGE_WHAT_IS_WRONG,
    );
  } else {
    addGrant(grants);
    start('Grant', { handcycles: [] }, {}, 'A new organization. Fill in what you know.');
  }
}

funder.append(
  ...FUNDERS.map(({ id, name }) => new Option(name, id)),
  new Option('Add one that isn’t listed', NEW_FUNDER),
);
funder.addEventListener('change', () => {
  if (funder.value) editFunder(funder.value);
});
get('new-grant').addEventListener('click', () => {
  Object.assign(subjects.Grant?.before ?? {}, addGrant(grants));
  grants.lastElementChild?.querySelector('input')?.focus();
});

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

function collect(kind: About, subject: Subject): Update {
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
  const name =
    kind === 'Organization'
      ? value('o-name')
      : kind === 'Grant'
        ? value('g-name')
        : `${value('h-maker')} ${value('h-model')}`;
  const sentId = id ?? (kind === 'Grant' ? 'GRANT-NEW' : undefined);
  return {
    about: kind === 'Grant' ? 'Organization' : kind,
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
        }
      : {}),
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
  const update = collect(kind, subject);
  const { added = [], removed = [] } = update.handcycles ?? {};
  if (!update.changes.length && !added.length && !removed.length && !update.note)
    return complain('Nothing is different yet. Change something above, or write us a note.');

  const endpoint = form.dataset.endpoint;
  if (!endpoint)
    return finished('One more step', 'Please e-mail us your update. We’ve written it for you.', update);
  send.disabled = true;
  send.textContent = 'Sending…';
  try {
    // As plain text: Apps Script cannot answer the question browsers ask before sending JSON.
    const response = await fetch(endpoint, { method: 'POST', body: JSON.stringify(update) });
    const answer = (await response.json()) as { ok?: boolean };
    if (!response.ok || !answer.ok) throw new Error('Not saved');
    finished('Thank you!', `We got your update about ${update.name} and will check it soon.`);
    delete subjects[kind];
    get<HTMLTextAreaElement>('note').value = '';
    which.value = '';
    funder.value = '';
    handcycle.choose([]);
  } catch {
    finished('That didn’t go through', 'Your update isn’t lost. Please e-mail it to us instead.', update);
  } finally {
    send.disabled = false;
    send.textContent = 'Send update';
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

// ---- Opening it ----

form.hidden = false;
const asked = new URLSearchParams(location.search);
const organization = ORGANIZATIONS.find((one) => one.organization.id === asked.get('org'));
if (organization) editOrganization(organization.organization);
const named = asked.get('name');
if (named) newOrganization(named, 'It isn’t on our map yet. Fill in what you know.');
const giver = asked.get('grant');
if (giver !== null) {
  (form.querySelector('[value="Grant"]') as HTMLInputElement).checked = true;
  if (FUNDERS.some(({ id }) => id === giver)) editFunder(giver);
}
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
