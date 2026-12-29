/** The handcycles of src/data/handcycles.json, and which of them an organization has. */
import makers from '../../data/handcycles.json';
import type { Organization } from '../handcycle-map/places';

export interface Handcycle {
  id: string;
  /** The model, without its make. */
  name: string;
  wiki: string;
  picture?: string;
  about?: string;
  website?: string;
  price?: string;
  eAssist?: string;
  quad?: string;
  offRoad?: string;
  suspension?: string;
  style?: string;
  weight?: string;
  maxRider?: string;
  /** A trike pedaled by foot: not offered as an organization's handcycle. */
  byFoot?: boolean;
  /** Ids it had before, which links still use. */
  was?: string[];
  /** Other full names for it, in the map's data. */
  called?: string[];
}
export interface Maker {
  id?: string;
  name: string;
  /** How its handcycles' names begin: "Stricker" for Stricker Handbikes. */
  make: string;
  wiki: string;
  /** Listed at the top, not under "Other manufacturers". */
  first?: boolean;
  handcycles: Handcycle[];
}

export const MAKERS: Maker[] = makers;

/** "Bowhead Rogue", but "Varna II" and not "Varna Varna II". */
export const fullName = (maker: Maker, handcycle: Handcycle) =>
  handcycle.name.startsWith(`${maker.make} `)
    ? handcycle.name
    : `${maker.make} ${handcycle.name}`;
export const isIt = (handcycle: Handcycle, id: string | null) =>
  id !== null && (handcycle.id === id || (handcycle.was?.includes(id) ?? false));
/** The full name of one, by its address on the wiki. */
export function onWikiAs(slug: string): string | undefined {
  for (const maker of MAKERS)
    for (const one of maker.handcycles)
      if (!one.byFoot && one.wiki.endsWith(`/handcycle/${slug}`)) return fullName(maker, one);
  return undefined;
}
export const unknownModel = (maker: Maker) => `${maker.name} (model not known)`;

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

const byName = new Map<string, string>();
for (const maker of MAKERS) {
  // "HandBikeGarage Scrambler" as well as "HandBikeGarage.it Scrambler".
  const makes = [maker.name, maker.make, maker.name.replace(/\.\w+$/, '')];
  for (const handcycle of maker.handcycles)
    byName.set(plain(fullName(maker, handcycle)), fullName(maker, handcycle));
  for (const handcycle of maker.handcycles)
    for (const name of handcycle.called ?? []) byName.set(plain(name), fullName(maker, handcycle));
  for (const make of makes) {
    byName.set(plain(make), unknownModel(maker));
    for (const handcycle of maker.handcycles)
      byName.set(plain(make + handcycle.name), fullName(maker, handcycle));
  }
}
/** Names in the map's data that the wiki spells another way. */
for (const [name, handcycle] of [
  ['Top End Force 3 with dual rear motors', 'Top End Force 3'],
  ['Stricker Tetra Lipo Smart', 'Stricker Lipo'],
  ['Quickie Shark', 'Sunrise Medical (model not known)'],
] as const)
  byName.set(plain(name), byName.get(plain(handcycle)) ?? handcycle);

/** What the form ticks for an organization, and the names it has no tile for. */
export function handcyclesOf(organization: Pick<Organization, 'name' | 'handcycles'> & { type: string }): { listed: string[]; others: string[] } {
  if (organization.type !== 'program') {
    const maker = MAKERS.find(({ name }) => plain(organization.name).startsWith(plain(name)));
    if (maker) return { listed: maker.handcycles.filter((one) => !one.byFoot).map((one) => fullName(maker, one)), others: [] };
  }
  const listed = new Set<string>();
  const others: string[] = [];
  for (const name of organization.handcycles ?? []) {
    const known = byName.get(plain(name));
    if (known) listed.add(known);
    else others.push(name);
  }
  return { listed: [...listed], others };
}
