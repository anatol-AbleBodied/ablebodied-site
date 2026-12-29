/** The questions about each grant of an organization that gives some. */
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
  { name: 'covers', label: 'What it pays for', rows: 3, hint: 'One on each line' },
  { name: 'not', label: 'What it doesn’t pay for', rows: 3 },
  { name: 'disability', label: 'For which disabilities', rows: 2 },
  { name: 'lives', label: 'Where people must live' },
  { name: 'age', label: 'Ages' },
  { name: 'money', label: 'Income limits', rows: 2 },
  { name: 'also', label: 'Other rules', rows: 2 },
  { name: 'cannot', label: 'Who can’t apply', rows: 2 },
  { name: 'prepare', label: 'What to prepare', rows: 3, hint: 'Such as quotes, letters and tax forms' },
  { name: 'decision', label: 'When people hear back' },
  { name: 'paid', label: 'Where the money goes', hint: 'Such as to the maker, or to the person' },
  { name: 'spend', label: 'How soon it must be spent' },
  { name: 'again', label: 'When people can apply again' },
  { name: 'link', label: 'Page to apply on', type: 'url' },
];

/** Adds a grant's questions to the form, and gives what they start with, by the names of their fields. */
export function addGrant(into: HTMLElement, known: Record<string, string> = {}): Record<string, string> {
  const index = into.childElementCount;
  const title = known.name ?? (index ? 'Another grant' : 'The grant');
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
    const value = known[name] ?? '';
    const box = document.createElement('div');
    box.className = 'field';
    const says = document.createElement('label');
    says.htmlFor = id;
    says.textContent = label;
    // Some of the wiki's short answers are a sentence, which one line would cut off.
    const long = rows || value.length > 40;
    const field = document.createElement(long && type !== 'url' ? 'textarea' : 'input');
    if (field instanceof HTMLTextAreaElement)
      // Room for all of it: on a phone a line holds about 32 letters.
      field.rows = Math.max(rows ?? 2, value.split('\n').reduce((sum, line) => sum + Math.ceil((line.length + 1) / 32), 0));
    else field.type = type ?? 'text';
    field.id = id;
    field.name = id;
    // Two new ones have the same title.
    field.dataset.label = `${title}${known.name ? '' : ` (new, ${index + 1})`}: ${label}`;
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
