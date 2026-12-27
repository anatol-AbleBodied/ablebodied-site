/** What the wiki has for every sport but cycling, src/data/equipment.json, and an organization's answer about it. */
import equipment from '../../data/equipment.json';
import type { Picker } from './picker';

export interface Model {
  name: string;
  maker?: string;
  gone?: boolean;
  picture?: string;
}
export interface Kind {
  name: string;
  picture?: string;
  models: Model[];
}
export const equipmentOf = (sport: string): { kinds: Kind[]; other: Model[] } =>
  (equipment as Record<string, { kinds: Kind[]; other: Model[] }>)[sport] ?? { kinds: [], other: [] };

/** "Bi-ski, Sprint XC (Models 1-4, Kneeler)" is two: a comma in brackets belongs to the name. */
export const namesIn = (text: string) => [
  ...new Set(text.split(/[,\n](?![^()]*\))/).map((name) => name.trim()).filter(Boolean)),
];

/** The names that were typed in, with "Add photos" for each. */
export function typedNames(
  field: HTMLInputElement,
  list: HTMLElement,
  /** Those with a tile of their own have their photos there. */
  isChosen: (name: string) => boolean,
  row: (name: string) => HTMLElement,
  renamed: (from: string, to: string) => void,
) {
  let before: string[] = [];
  return {
    names: () => namesIn(field.value),
    show(fresh = false) {
      const names = namesIn(field.value);
      if (!fresh && names.length === before.length)
        for (const [index, name] of names.entries())
          if (name !== before[index]) renamed(before[index] ?? '', name);
      before = names;
      list.replaceChildren(
        ...names
          .filter((name) => !isChosen(name))
          .map((name) => {
            const item = document.createElement('li');
            const label = document.createElement('span');
            label.textContent = name;
            item.append(label, row(name));
            return item;
          }),
      );
    },
  };
}

/** Puts an answer in words on the tiles, and what has none in the field for other equipment. */
export function fill(picker: Picker, others: HTMLInputElement, text: string) {
  const tiles = new Map(picker.values().map((value) => [value.toLowerCase(), value]));
  const names = namesIn(text);
  picker.choose(names.flatMap((name) => tiles.get(name.toLowerCase()) ?? []));
  others.value = names.filter((name) => !tiles.has(name.toLowerCase())).join(', ');
}
