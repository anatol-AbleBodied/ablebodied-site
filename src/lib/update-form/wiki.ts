/**
 * What the wiki says now of each organization, grant, camp and piece of equipment. Every build of the
 * wiki writes it (wiki/form-data.ts in Alfredx48/TheSciClub), so the form knows all that the wiki has.
 */
import { SPORTS } from './sports';

export interface FromWiki {
  /** Its page, as /org/borp. */
  address: string;
  sports: string[];
  /** Their pages' names. */
  handcycles: string[];
  /** All that its page shows under cycling: the name there, and its page's name or ''. */
  cycles?: [name: string, page: string][];
  /** By the names of the form's fields. */
  values: Record<string, string | boolean>;
}
interface Listing {
  id: string;
  values: Record<string, string>;
}
export interface Listings {
  items: Listing[];
  grants: (Listing & { grants: Record<string, string>[] })[];
  /** `before`: the month of the last one, when the next is not known. */
  camps: (Listing & { before?: string })[];
}

/** The organizations' details are in this many files (PARTS there). */
const PARTS = 50;

async function read<What>(name: string): Promise<What> {
  const site = (document.getElementById('update') as HTMLElement).dataset.wiki;
  const response = await fetch(new URL(`/form/${name}.json`, site), { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return (await response.json()) as What;
}

export const names = () => read<[id: string, name: string, town: string][]>('organizations');

export async function detailsFor(id: string) {
  const number = id.replace(/\D/g, '');
  if (!number) return undefined;
  return (await read<Record<string, FromWiki | undefined>>(`organizations-${Number(number) % PARTS}`))[id];
}

/** "snow, trails" in the form's words. */
const sportsIn = (ids = '') =>
  ids
    .split(', ')
    .map((id) => SPORTS.find((sport) => sport.id === id)?.name ?? id)
    .join(', ');

export async function listings(): Promise<Listings> {
  const all = await read<Listings>('listings');
  for (const { values } of all.items) values.sport = sportsIn(values.sport);
  for (const { values } of all.camps) if (values.sports) values.sports = sportsIn(values.sports);
  return all;
}
