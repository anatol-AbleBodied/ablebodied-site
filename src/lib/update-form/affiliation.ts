/**
 * How whoever sends an update is connected to what it is about (2026-12-23): we weigh an update
 * from a maker's own staff, or an organization's, differently from a rider's. At least one is
 * ticked before it is sent, and "No connection" stands alone.
 */
export type Kind = 'Organization' | 'Handcycle' | 'Equipment';

export const NO_CONNECTION = 'No connection';

/** The choices, in the name of the organization, or of the maker of a handcycle or other equipment. */
const choicesFor = (kind: Kind, name: string) =>
  kind === 'Organization'
    ? [`I work or volunteer for ${name}`, 'I take part in what they offer', NO_CONNECTION]
    : [`I work for ${name}`, 'I own one', 'I run a program that has them', NO_CONNECTION];

export function affiliation(box: HTMLFieldSetElement) {
  const legend = box.querySelector('legend') as HTMLLegendElement;
  const choices = box.querySelector('.choices') as HTMLElement;
  let now = '';

  const boxes = () => [...choices.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];

  /** Names what is updated. The ticks stay while it is the same one, and go when it changes. */
  function about(kind: Kind, name: string) {
    const who = name.trim() || (kind === 'Organization' ? 'this organization' : 'its maker');
    const key = `${kind} ${who}`;
    if (key === now) return;
    now = key;
    legend.textContent = `How are you connected to ${who}?`;
    choices.replaceChildren(
      ...choicesFor(kind, who).map((choice) => {
        const label = document.createElement('label');
        const tick = document.createElement('input');
        tick.type = 'checkbox';
        tick.value = choice;
        tick.addEventListener('change', () => {
          if (!tick.checked) return;
          // "No connection" and any of the others cannot both be true.
          for (const other of boxes())
            if (other !== tick && (choice === NO_CONNECTION || other.value === NO_CONNECTION)) other.checked = false;
        });
        label.append(tick, ` ${choice}`);
        return label;
      }),
    );
  }

  return {
    about,
    chosen: () => boxes().filter((tick) => tick.checked).map((tick) => tick.value),
    first: () => boxes()[0],
    clear: () => {
      for (const tick of boxes()) tick.checked = false;
    },
  };
}
