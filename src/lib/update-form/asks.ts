/**
 * "Has e-assist" and "Adapted for quadriplegics", asked beside each handcycle chosen for an organization.
 * The answers go into two text fields that list the handcycles, as the organization's wiki page does.
 */
import { MAKERS, fullName } from './catalog';

type Ask = 'eAssist' | 'quads';
const ASKS: [Ask, string][] = [
  ['eAssist', 'Has e-assist'],
  ['quads', 'Adapted for quadriplegics'],
];

/** Handcycles that always have a motor. Quad options are for the buyer to add, so no model is ticked for quads. */
const MOTORED = new Set(
  MAKERS.flatMap((maker) =>
    maker.handcycles
      .filter(({ eAssist }) => eAssist === 'Yes' || eAssist === 'Motor only')
      .map((one) => fullName(maker, one)),
  ),
);
const MODELS = new Map(
  MAKERS.flatMap((maker) => maker.handcycles.map((one) => [fullName(maker, one), one.name] as const)),
);
const words = (text: string) => text.toLowerCase().split(/[^a-z0-9-]+/).filter(Boolean);

/** Which of these handcycles a wiki page's own words name: "Nuke and Mako", "Some of the Top End Excelerators". */
function named(text: string, handcycles: string[]): string[] {
  const said = words(text);
  const found = handcycles.filter((name) => {
    const model = words(MODELS.get(name) ?? '');
    return model.length > 0 && model.every((word) => said.some((one) => one === word || one === `${word}s`));
  });
  // "Force 3 Dual Motor" is not also a "Force 3".
  const within = (name: string, other: string) =>
    words(name).length < words(other).length && words(name).every((word) => words(other).includes(word));
  return found.filter((name) => !found.some((other) => within(name, other)));
}

export function asker(fields: Record<Ask, HTMLInputElement>, chosen: () => string[]) {
  const ticks: Record<Ask, Map<string, boolean>> = { eAssist: new Map(), quads: new Map() };
  /** What the wiki says, and the ticks that stand for it: its own words stay until a tick changes. */
  const before: Record<Ask, { text: string; list: string }> = {
    eAssist: { text: '', list: '' },
    quads: { text: '', list: '' },
  };

  const ticked = (ask: Ask, name: string) => ticks[ask].get(name) ?? (ask === 'eAssist' && MOTORED.has(name));
  const list = (ask: Ask, names: string[]) =>
    names
      .filter((name) => ticked(ask, name))
      .map((name) => name.replace(' (model not known)', ''))
      .join(', ');

  function write() {
    for (const [ask] of ASKS) {
      const now = list(ask, chosen());
      fields[ask].value = now === before[ask].list ? before[ask].text : now;
    }
  }

  return {
    write,
    /** After the fields are filled in with what the wiki says, for an organization with these handcycles. */
    start(names: string[]) {
      for (const [ask] of ASKS) {
        const text = fields[ask].value.trim();
        ticks[ask] = new Map(named(text, names).map((name) => [name, true]));
        before[ask] = { text, list: list(ask, names) };
      }
    },
    ask(name: string): HTMLElement {
      const asks = document.createElement('span');
      asks.className = 'asks';
      for (const [ask, question] of ASKS) {
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = ticked(ask, name);
        box.setAttribute('aria-label', `${name}: ${question}`);
        box.addEventListener('change', () => {
          ticks[ask].set(name, box.checked);
          write();
        });
        label.append(box, question);
        asks.append(label);
      }
      return asks;
    },
  };
}
