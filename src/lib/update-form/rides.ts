/** "Recommended trails or rides" of src/pages/update.astro: any number of them, each with a name, a link and a note. */
export interface Ride {
  name: string;
  link: string;
  note: string;
}

const FIELDS = [
  { key: 'name', label: 'Name', type: 'text', most: 120 },
  { key: 'link', label: 'Link', type: 'url', most: 500 },
  { key: 'note', label: 'Note, such as the distance, surface or gates', type: 'text', most: 300 },
] as const;

export function rides(root: HTMLElement) {
  const list = root.querySelector('ul') as HTMLUListElement;
  const more = root.querySelector('.add') as HTMLButtonElement;
  const field = root.querySelector('input[type="hidden"]') as HTMLInputElement;

  const rows = () => [...list.children].map((row) => [...row.querySelectorAll('input')]);
  const now = (): Ride[] =>
    rows()
      .map(([name, link, note]) => ({
        name: name?.value.trim() ?? '',
        link: link?.value.trim() ?? '',
        note: note?.value.trim() ?? '',
      }))
      .filter(({ name, link, note }) => name || link || note);
  /** For the spreadsheet: one a line. */
  const write = () =>
    (field.value = now()
      .map(({ name, link, note }) => [name, link, note].filter(Boolean).join(' | '))
      .join('\n'));

  function add(ride?: Ride) {
    const row = document.createElement('li');
    const number = list.childElementCount + 1;
    for (const { key, label, type, most } of FIELDS) {
      const input = document.createElement('input');
      input.type = type;
      input.maxLength = most;
      input.placeholder = label;
      input.className = key;
      input.setAttribute('aria-label', `Trail or ride ${number}: ${label}`);
      input.value = ride?.[key] ?? '';
      row.append(input);
    }
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Remove trail or ride ${number}`);
    remove.addEventListener('click', () => {
      row.remove();
      write();
      more.focus();
    });
    row.append(remove);
    list.append(row);
    return row;
  }

  more.addEventListener('click', () => add().querySelector('input')?.focus());
  list.addEventListener('input', write);

  return {
    now,
    write,
    links: () => [...list.querySelectorAll<HTMLInputElement>('.link')],
    start(known: Ride[] = []) {
      list.replaceChildren();
      for (const ride of known) add(ride);
      write();
    },
  };
}
