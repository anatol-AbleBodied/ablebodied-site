/** What the drop-downs with pictures show. */
import type { Section, Tile } from '../../components/PickerSection.astro';
import { MAKERS, type Maker, fullName, unknownModel } from './catalog';
import { type Model, equipmentOf } from './equipment';
import { OTHERS } from './sports';

const facts = (one: Maker['handcycles'][number]) =>
  [
    one.style,
    one.eAssist === 'Yes'
      ? 'e-assist'
      : one.eAssist === 'Optional'
        ? 'optional e-assist'
        : one.eAssist === 'Motor only'
          ? 'motor only'
          : '',
    one.quad === 'Yes' ? 'quad options' : '',
  ]
    .filter(Boolean)
    .join(' · ');
const sectionOf = (maker: Maker, many: boolean): Section => ({
  title: maker.name,
  open: many && maker.first,
  tiles: [
    ...maker.handcycles
      .filter((one) => !many || !one.byFoot)
      .map((one) => ({
        value: fullName(maker, one),
        name: one.name,
        small: facts(one),
        picture: one.picture,
        find: `${maker.name} ${one.name} ${one.style ?? ''} handcycle`,
      })),
    ...(many
      ? [{ value: unknownModel(maker), name: 'Not sure which model', small: `or another ${maker.name}`, unsure: true, find: maker.name }]
      : []),
  ],
});

/** Every handcycle, by manufacturer. `many`: those an organization has, else to choose one. */
export function handcycleSections(many: boolean): Section[] {
  const others = MAKERS.filter((maker) => !maker.first).map((maker) => sectionOf(maker, many));
  return [
    ...MAKERS.filter((maker) => maker.first).map((maker) => sectionOf(maker, many)),
    { title: 'Other manufacturers', count: others.length, sections: others },
  ];
}

const tileOf =
  (kind: string) =>
  ({ name, maker, gone, picture }: Model): Tile => ({
    value: name,
    name,
    small: gone ? 'No longer sold' : undefined,
    picture,
    find: `${name} ${maker ?? ''} ${kind}`,
  });

/** The models of one sport's equipment, by kind. */
export function modelSections(sport: string): Section[] {
  const { kinds, other } = equipmentOf(sport);
  return [
    ...kinds.map((kind) => ({ title: kind.name, tiles: kind.models.map(tileOf(kind.name)) })),
    { title: 'Other equipment', tiles: other.map(tileOf('')) },
  ].filter(({ tiles }) => tiles.length);
}

const countOf = ({ tiles = [], sections = [] }: Section): number =>
  tiles.length + sections.reduce((sum, section) => sum + countOf(section), 0);

/** All equipment, to choose one: handcycles, then every other sport's. */
export const everySection = (): Section[] =>
  [
    { title: 'Handcycles', sections: handcycleSections(false) },
    ...OTHERS.map(({ id, name }) => ({ title: name, sections: modelSections(id) })),
  ]
    .map((section) => ({ ...section, count: countOf(section) }))
    .filter(({ count }) => count);
