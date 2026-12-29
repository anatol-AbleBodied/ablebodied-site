/** The answers that have a text editor (editor.ts): the fields marked data-rich in src/pages/update.astro. */
import type { photos } from './photos';

type Pictures = ReturnType<typeof photos>;
type Box = ReturnType<typeof import('./editor')['edit']>;

/** Shown with the pictures that stand in it, and in the spreadsheet. */
const called = ({ id, dataset }: HTMLTextAreaElement) =>
  dataset.label === 'About' ? 'About it' : (dataset.label ?? id);

export function texts(form: HTMLElement, pictures: () => Pictures) {
  const fields = [...form.querySelectorAll<HTMLTextAreaElement>('textarea[data-rich]')];
  /** Those that have Markdown in them now. */
  const written = new Set<HTMLTextAreaElement>();
  const boxes = new Map<HTMLTextAreaElement, Box>();
  const isShown = (field: HTMLElement) => !!field.parentElement?.getClientRects().length;
  let loading: Promise<typeof import('./editor') | undefined> | undefined;

  /** Gives every one that is shown its editor. Without it, on a poor connection, the plain field stays. */
  async function show() {
    if (!fields.some((field) => isShown(field) && !boxes.has(field))) return;
    loading ??= import('./editor').catch(() => (loading = undefined));
    const editor = await loading;
    if (!editor) return;
    for (const field of fields) {
      if (!isShown(field) || boxes.has(field)) continue;
      const box = editor.edit(field, { add: pictures().addToText, see: pictures().see }, (markdown) => {
        if (markdown) written.add(field);
        else written.delete(field);
        pictures().show();
      });
      boxes.set(field, box);
      box.load(written.has(field));
    }
  }

  return {
    show,
    /** After the field was filled in. */
    start(field: HTMLTextAreaElement, markdown = false) {
      if (markdown) written.add(field);
      else written.delete(field);
      boxes.get(field)?.load(markdown);
    },
    /** The names of the shown ones that have Markdown in them. */
    markdown: () => fields.filter((field) => written.has(field) && field.value && isShown(field)),
    /** The pictures in those that are shown, or in all: their descriptions, and which one they stand in. */
    pictures(all = false) {
      const found = new Map<string, { description: string; in: string }>();
      for (const field of fields)
        if (written.has(field) && (all || isShown(field)))
          for (const [, description = '', id = ''] of field.value.matchAll(/!\[([^\]]*)\]\(photo:([\w-]+)\)/g))
            found.set(id, { description, in: called(field) });
      return found;
    },
  };
}
