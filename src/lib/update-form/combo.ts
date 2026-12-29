/** A text field that suggests what is known as somebody types, or to add what is not. */
export interface Entry {
  name: string;
  /** Under its name. */
  small: string;
  /** The words it is found by, in small letters. */
  find: string;
  choose(): void;
}

/** Shown at once: thousands would make typing slow. */
const MOST = 100;

export function combo(
  field: HTMLInputElement,
  list: HTMLUListElement,
  entries: () => Entry[],
  add: (typed: string) => void,
  /** One is chosen: opened again, the list shows them all. */
  isChosen: () => boolean,
) {
  let at = -1;
  const options = () => [...list.querySelectorAll<HTMLElement>('[role="option"]')];

  function mark(index: number) {
    at = index;
    for (const [i, option] of options().entries()) option.setAttribute('aria-selected', String(i === at));
    const option = options()[at];
    option?.scrollIntoView({ block: 'nearest' });
    if (option) field.setAttribute('aria-activedescendant', option.id);
    else field.removeAttribute('aria-activedescendant');
  }

  function close() {
    list.hidden = true;
    field.setAttribute('aria-expanded', 'false');
    mark(-1);
  }

  function option(label: string, under: string, choose: () => void) {
    const item = document.createElement('li');
    item.id = `${field.id}-${list.childElementCount}`;
    item.setAttribute('role', 'option');
    item.append(label);
    if (under) {
      const small = document.createElement('small');
      small.textContent = under;
      item.append(small);
    }
    // Not a press: the field must not lose focus first.
    item.addEventListener('mousedown', (event) => event.preventDefault());
    item.addEventListener('click', () => {
      choose();
      close();
    });
    list.append(item);
    return item;
  }

  function suggest(typed = field.value.trim()) {
    const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
    list.replaceChildren();
    const found = entries().filter(({ find }) => words.every((word) => find.includes(word)));
    for (const { name, small, choose } of found.slice(0, MOST)) option(name, small, choose);
    if (found.length > MOST) {
      const rest = document.createElement('li');
      rest.className = 'rest';
      rest.textContent = `${(found.length - MOST).toLocaleString('en-US')} more. Type a name or city to find yours.`;
      list.append(rest);
    }
    option(typed ? `Add “${typed}” as a new one` : 'Add one that isn’t listed', '', () => add(typed)).classList.add('new');
    list.hidden = false;
    list.scrollTop = 0;
    field.setAttribute('aria-expanded', 'true');
    mark(-1);
  }

  field.addEventListener('input', () => suggest());
  field.addEventListener('click', () => {
    field.select();
    suggest(isChosen() ? '' : field.value.trim());
  });
  field.addEventListener('blur', close);
  field.addEventListener('keydown', (event) => {
    const count = options().length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) suggest(isChosen() ? '' : field.value.trim());
      else if (event.key === 'ArrowDown') mark((at + 1) % count);
      else mark(at <= 0 ? count - 1 : at - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!list.hidden) options()[Math.max(at, 0)]?.click();
    } else if (event.key === 'Escape') close();
  });

  return {
    /** What there is to suggest came while the list was open. */
    refresh() {
      if (!list.hidden) suggest();
    },
  };
}
