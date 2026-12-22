/** The side of the form for organizations that give grants: their details, and each of their grants. */
import funders from '../../data/grants.json';

interface Grant {
  name: string;
  amount: string;
  who: string[];
  link: string;
  covers?: string[];
  not?: string[];
  prepare?: string[];
  paid?: string;
  spend?: string;
  again?: string;
  decision?: string;
  windows?: { opens: string; closes: string }[];
  deadlines?: string[];
  when?: string;
  allYear?: boolean;
}
export interface Funder {
  id: string;
  name: string;
  about: string;
  website: string;
  email?: string;
  phone?: string;
  place?: string;
  tips?: string[];
  grants: Grant[];
}
/** The wiki's copy, wiki/data/grants.json in its own repository. */
export const FUNDERS = funders as Funder[];

interface Ask {
  name: string;
  label: string;
  hint?: string;
  rows?: number;
  type?: 'url';
}
const ASKS: Ask[] = [
  { name: 'name', label: 'Name of the grant' },
  { name: 'amount', label: 'Amount' },
  { name: 'dates', label: 'When to apply', rows: 3, hint: 'First and last days, or that it is open all year, paused or ended' },
  { name: 'decision', label: 'When people hear back' },
  { name: 'who', label: 'Who can apply', rows: 4, hint: 'One on each line' },
  { name: 'prepare', label: 'What to prepare', rows: 4, hint: 'Such as quotes, letters and tax forms' },
  { name: 'covers', label: 'What it pays for', rows: 4 },
  { name: 'not', label: 'What it doesn’t pay for', rows: 4 },
  { name: 'paid', label: 'Where the money goes' },
  { name: 'spend', label: 'How soon it must be spent' },
  { name: 'again', label: 'When people can apply again' },
  { name: 'link', label: 'Page to apply on', type: 'url' },
];

const day = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });
const lines = (items: string[] = []) => items.join('\n');

function valuesOf(grant: Grant): Record<string, string> {
  const { windows = [], deadlines = [], when, allYear } = grant;
  return {
    name: grant.name,
    amount: grant.amount,
    dates: lines([
      ...windows.map(({ opens, closes }) => `${day(opens)} to ${day(closes)}`),
      ...deadlines.map((last) => `By ${day(last)}`),
      ...(when ? [when] : allYear ? ['Open all year'] : []),
    ]),
    decision: grant.decision ?? '',
    who: lines(grant.who),
    prepare: lines(grant.prepare),
    covers: lines(grant.covers),
    not: lines(grant.not),
    paid: grant.paid ?? '',
    spend: grant.spend ?? '',
    again: grant.again ?? '',
    link: grant.link,
  };
}

/** Adds a grant's questions to the form, and gives what they start with, by the names of their fields. */
export function addGrant(into: HTMLElement, grant?: Grant): Record<string, string> {
  const index = into.childElementCount;
  const known: Record<string, string> = grant ? valuesOf(grant) : {};
  const title = grant?.name ?? 'Another grant';
  const block = document.createElement('fieldset');
  block.className = 'grant';
  const legend = document.createElement('legend');
  legend.textContent = title;
  const fields = document.createElement('div');
  fields.className = 'fields';
  block.append(legend, fields);
  const values: Record<string, string> = {};
  for (const { name, label, hint, rows, type } of ASKS) {
    const id = `grant-${index}-${name}`;
    const field = document.createElement(rows ? 'textarea' : 'input');
    const value = known[name] ?? '';
    // Room for all of it: on a phone a line holds about 32 letters.
    const needed = value.split('\n').reduce((sum, line) => sum + Math.ceil((line.length + 1) / 32), 1);
    if (field instanceof HTMLTextAreaElement) field.rows = Math.max(rows ?? 3, needed);
    else field.type = type ?? 'text';
    field.id = id;
    field.name = id;
    field.dataset.label = `${title}${grant ? '' : ` (${index + 1})`}: ${label}`;
    const box = document.createElement('div');
    box.className = 'field';
    const says = document.createElement('label');
    says.htmlFor = id;
    says.textContent = label;
    box.append(says, field);
    if (hint) {
      const small = document.createElement('small');
      small.id = `${id}-hint`;
      small.textContent = hint;
      field.setAttribute('aria-describedby', small.id);
      box.append(small);
    }
    fields.append(box);
    values[id] = value;
  }
  into.append(block);
  return values;
}
