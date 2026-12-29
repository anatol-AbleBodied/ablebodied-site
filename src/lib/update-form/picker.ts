/** Runs src/components/Picker.astro. */
export interface Picker {
  chosen(): string[];
  /** All that can be chosen. */
  values(): string[];
  choose(names: string[]): void;
  close(): void;
}

/** `ask` makes what is asked about each chosen one, shown with its name. */
export function picker(
  root: HTMLElement,
  onChange: () => void = () => {},
  ask?: (name: string) => HTMLElement[],
): Picker {
  const find = <T extends Element>(selector: string) => root.querySelector<T>(selector) as T;
  const all = <T extends Element>(selector: string, from: ParentNode = root) => [
    ...from.querySelectorAll<T>(selector),
  ];
  const open = find<HTMLButtonElement>('.open');
  const openText = find<HTMLElement>('.open-text');
  const list = find<HTMLElement>('.list');
  const search = find<HTMLInputElement>('.search input');
  const none = find<HTMLElement>('.none');
  const chips = root.querySelector<HTMLUListElement>('.chosen');
  const boxes = all<HTMLInputElement>('.tile input');
  const sections = all<HTMLDetailsElement>('details');
  const label = root.dataset.label ?? '';
  /** Which sections were open before a search opened those it found something in. */
  let before: boolean[] | undefined;

  const ticked = () => boxes.filter((box) => box.checked);

  function show(opened: boolean) {
    list.hidden = !opened;
    open.setAttribute('aria-expanded', String(opened));
  }

  function draw() {
    const chosen = ticked();
    openText.textContent = !chosen.length
      ? label
      : chips
        ? `${chosen.length} chosen – add or remove`
        : (chosen[0]?.value ?? '');
    for (const section of sections) {
      const count = section.querySelectorAll('.tile input:checked').length;
      const mark = section.querySelector('.ticked');
      if (mark) mark.textContent = chips && count ? `${count} chosen` : '';
    }
    chips?.replaceChildren(
      ...chosen.map((box) => {
        const chip = document.createElement('li');
        const picture = box.parentElement?.querySelector('img');
        if (picture) {
          const small = document.createElement('img');
          small.src = picture.src;
          small.alt = '';
          chip.append(small);
        } else if (ask) {
          const none = document.createElement('small');
          none.className = 'no-picture';
          none.textContent = 'No picture yet';
          chip.append(none);
        }
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `Remove ${box.value}`);
        remove.addEventListener('click', () => {
          box.checked = false;
          changed();
          open.focus();
        });
        const name = document.createElement('span');
        name.textContent = box.value;
        chip.append(name, ...(ask?.(box.value) ?? []), remove);
        return chip;
      }),
    );
  }

  function changed() {
    draw();
    onChange();
  }

  function filter() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let found = 0;
    for (const tile of all<HTMLElement>('.tile')) {
      tile.hidden = !words.every((word) => tile.dataset.find?.includes(word));
      if (!tile.hidden) found++;
    }
    if (words.length) before ??= sections.map((section) => section.open);
    for (const [index, section] of sections.entries()) {
      const some = section.querySelector('.tile:not([hidden])') !== null;
      section.hidden = !some;
      if (words.length) section.open = some;
      else if (before) section.open = before[index] ?? false;
    }
    if (!words.length) before = undefined;
    none.hidden = found > 0;
  }

  open.addEventListener('click', () => show(list.hidden));
  root.querySelector('.done')?.addEventListener('click', () => {
    show(false);
    open.focus();
    root.scrollIntoView({ block: 'nearest' });
  });
  list.addEventListener('keydown', (event) => {
    // Enter in the search must not send the form.
    if (event.key === 'Enter' && event.target === search) event.preventDefault();
    if (event.key !== 'Escape') return;
    event.preventDefault();
    show(false);
    open.focus();
  });
  search.addEventListener('input', filter);
  for (const box of boxes) box.addEventListener('change', changed);
  if (!chips)
    // One choice: a click or tap closes the list. Arrow keys (no `detail`) only move the choice.
    list.addEventListener('click', (event) => {
      if (event.detail && event.target instanceof Element && event.target.closest('.tile')) show(false);
    });

  return {
    chosen: () => ticked().map((box) => box.value),
    values: () => boxes.map((box) => box.value),
    choose(names) {
      for (const box of boxes) box.checked = names.includes(box.value);
      search.value = '';
      filter();
      draw();
    },
    close: () => show(false),
  };
}
