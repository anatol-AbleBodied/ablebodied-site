/**
 * The text editor of the longer answers, with the buttons of the one in The SCI Club's app. It keeps
 * Markdown in the field it stands for: headings, bold, italic, links, lists, quotes, and pictures as
 * ![description](photo:ID), whose photos are sent with the update. Loaded once it is needed, because it is large.
 */
import { Editor, type JSONContent } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { Markdown } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';

interface Photos {
  /** Adds them to the update and gives their ids. */
  add(files: File[], says: (text: string) => void): Promise<string[]>;
  /** The address to show one at. Absent: it was sent before, and is on the wiki. */
  see(id: string): string | undefined;
}

/** The app's icons, from Lucide. */
const icon = (inside: string) =>
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inside}</svg>`;
const TOOLS: { name: string; icon: string; run: (editor: Editor) => void; on: string }[] = [
  {
    name: 'Bold',
    icon: '<path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8"/>',
    run: (e) => e.chain().focus().toggleBold().run(),
    on: 'bold',
  },
  {
    name: 'Italic',
    icon: '<path d="M19 4h-9M14 20H5M15 4 9 20"/>',
    run: (e) => e.chain().focus().toggleItalic().run(),
    on: 'italic',
  },
  {
    name: 'Heading',
    icon: '<path d="M6 12h12M6 20V4M18 20V4"/>',
    run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(),
    on: 'heading',
  },
  {
    name: 'Quote',
    icon: '<path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/><path d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/>',
    run: (e) => e.chain().focus().toggleBlockquote().run(),
    on: 'blockquote',
  },
  {
    name: 'Bulleted list',
    icon: '<path d="M3 5h.01M3 12h.01M3 19h.01M8 5h13M8 12h13M8 19h13"/>',
    run: (e) => e.chain().focus().toggleBulletList().run(),
    on: 'bulletList',
  },
  {
    name: 'Numbered list',
    icon: '<path d="M11 5h10M11 12h10M11 19h10M4 4h1v5M4 9h2M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02"/>',
    run: (e) => e.chain().focus().toggleOrderedList().run(),
    on: 'orderedList',
  },
];
const LINK = '<path d="M9 17H7A5 5 0 0 1 7 7h2M15 7h2a5 5 0 1 1 0 10h-2M8 12h8"/>';
const PHOTO =
  '<path d="M16 5h6M19 2v6M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/><circle cx="9" cy="9" r="2"/>';
const EYE =
  '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>';

/** In Markdown a bracket would end the description. */
const plain = (text: string) => text.replaceAll('[', '(').replaceAll(']', ')').replace(/[\\\n]/g, ' ');
const isLink = (text: string) => /^https?:\/\/[^\s"<>()]+$/.test(text);
const idIn = (src: unknown) => /^photo:([\w-]+)$/.exec(String(src))?.[1];

const BLOCKS = ['doc', 'paragraph', 'heading', 'blockquote', 'bulletList', 'orderedList', 'listItem', 'image'];
const wordsOf = (node: JSONContent): string => node.text ?? (node.content ?? []).map(wordsOf).join('');
/** What was typed as Markdown, with only what the editor can write: no picture or link of another kind. */
function known(node: JSONContent): JSONContent[] {
  if (node.type === 'text') {
    const marks = (node.marks ?? []).filter(
      ({ type, attrs }) => type === 'bold' || type === 'italic' || (type === 'link' && isLink(String(attrs?.href))),
    );
    return [{ type: 'text', text: node.text ?? '', ...(marks.length ? { marks } : {}) }];
  }
  if (node.type === 'hardBreak') return [node];
  if (node.type === 'image') {
    if (idIn(node.attrs?.src)) return [node];
    return node.attrs?.alt ? [{ type: 'text', text: node.attrs.alt }] : [];
  }
  if (!BLOCKS.includes(node.type ?? '')) {
    const text = wordsOf(node);
    return text ? [{ type: 'paragraph', content: [{ type: 'text', text }] }] : [];
  }
  const content = (node.content ?? []).flatMap(known);
  if (node.type !== 'paragraph' || !content.some(({ type }) => type === 'image'))
    return [{ ...node, ...(node.content ? { content } : {}) }];
  // A picture stands on a line of its own.
  const parts: JSONContent[] = [];
  for (const one of content) {
    const last = parts.at(-1);
    if (one.type === 'image') parts.push(one);
    else if (last?.type === 'paragraph') last.content?.push(one);
    else parts.push({ type: 'paragraph', content: [one] });
  }
  return parts;
}

const TAGS: Record<string, string> = {
  paragraph: 'p',
  heading: 'h3',
  blockquote: 'blockquote',
  bulletList: 'ul',
  orderedList: 'ol',
  listItem: 'li',
  hardBreak: 'br',
  bold: 'strong',
  italic: 'em',
  link: 'a',
};

export function edit(field: HTMLTextAreaElement, photos: Photos, changed: (markdown: boolean) => void) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '') => {
    const one = document.createElement(tag);
    if (className) one.className = className;
    return one;
  };
  const label = document.querySelector<HTMLElement>(`label[for="${field.id}"]`);
  const called = label?.textContent?.trim() ?? '';
  if (label) label.id ||= `${field.id}-label`;
  const root = make('div', 'editor');
  const bar = make('div', 'tools');
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', `Format the text: ${called}`);
  const place = make('div');
  /** The same text as Markdown, to write it that way. */
  const raw = make('textarea', 'raw');
  raw.hidden = true;
  raw.rows = 6;
  raw.setAttribute('aria-label', `${called}, in Markdown`);
  const preview = make('section', 'preview');
  preview.hidden = true;
  preview.setAttribute('aria-label', `Preview: ${called}`);
  const says = make('p', 'says');
  says.setAttribute('role', 'status');
  const say = (text: string) => (says.textContent = text);

  const Picture = Image.extend({
    // Not dragged: a drop could put it inside a quote.
    draggable: false,
    // Never one from another site.
    parseHTML: () => [{ tag: 'img[src^="photo:"]' }],
    addNodeView:
      () =>
      ({ node, getPos, editor }) => {
        const figure = make('figure');
        figure.contentEditable = 'false';
        const src = photos.see(idIn(node.attrs.src) ?? '');
        const shown = document.createElement(src ? 'img' : 'span');
        if (shown instanceof HTMLImageElement) {
          shown.src = src ?? '';
          shown.alt = '';
        } else shown.textContent = 'A picture that is on the wiki';
        const alt = make('input');
        alt.type = 'text';
        alt.maxLength = 200;
        alt.placeholder = 'Description';
        alt.setAttribute('aria-label', 'Description of the picture, optional');
        alt.value = node.attrs.alt ?? '';
        alt.addEventListener('input', () => {
          const at = getPos();
          if (at !== undefined)
            editor.view.dispatch(editor.state.tr.setNodeAttribute(at, 'alt', plain(alt.value)));
        });
        const remove = make('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.setAttribute('aria-label', 'Remove the picture');
        remove.addEventListener('click', () => {
          const at = getPos();
          if (at !== undefined) editor.chain().focus().deleteRange({ from: at, to: at + 1 }).run();
        });
        figure.append(shown, remove, alt);
        return {
          dom: figure,
          stopEvent: ({ target }: Event) => target === alt || target === remove,
          ignoreMutation: () => true,
          // Its description is typed here: a new view would take the focus away.
          update: (next) => next.type === node.type && next.attrs.src === node.attrs.src,
        };
      },
  });

  async function addPictures(files: File[]) {
    if (!files.length) return;
    const ids = await photos.add(files, say);
    if (!ids.length) return;
    if (!raw.hidden) {
      const at = raw.selectionEnd;
      const before = raw.value.slice(0, at).trimEnd();
      const lines = `${before ? '\n\n' : ''}${ids.map((id) => `![](photo:${id})`).join('\n\n')}\n\n`;
      raw.value = before + lines + raw.value.slice(at).trimStart();
      raw.selectionStart = raw.selectionEnd = before.length + lines.length;
      raw.focus();
      readRaw();
      return;
    }
    // After what is selected, not in its place. A picture stands after a list or quote, not in it.
    const { $to, to } = editor.state.selection;
    const at = $to.depth > 1 ? $to.after(1) : to;
    editor
      .chain()
      .focus()
      .insertContentAt(at, [
        ...ids.map((id) => ({ type: 'image', attrs: { src: `photo:${id}` } })),
        { type: 'paragraph' },
      ])
      .run();
  }
  const picturesIn = (data: DataTransfer | null) =>
    [...(data?.files ?? [])].filter(({ type }) => type.startsWith('image/'));
  /** Whether it was pictures. */
  function take(event: ClipboardEvent | DragEvent, data: DataTransfer | null) {
    const files = picturesIn(data);
    // Copied from a document: its words, not a picture of them.
    if (!files.length || (event.type === 'paste' && data?.types.includes('text/plain'))) return false;
    event.preventDefault();
    addPictures(files);
    return true;
  }

  const editor = new Editor({
    element: place,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        link: { openOnClick: false, protocols: ['http', 'https'], isAllowedUri: (url) => isLink(url) },
      }),
      Picture,
      Markdown,
    ],
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': `${field.id}-label`,
        'aria-placeholder': 'Write here. You can paste pictures too.',
        ...(field.getAttribute('aria-describedby') ? { 'aria-describedby': `${field.id}-hint` } : {}),
      },
      handlePaste: (_, event) => take(event, event.clipboardData),
      handleDrop: (_, event) => take(event, event.dataTransfer),
    },
    onUpdate: write,
    onTransaction: ({ editor }) => {
      root.classList.toggle('empty', editor.isEmpty);
      for (const [index, { on }] of TOOLS.entries())
        bar.children[index]?.setAttribute('aria-pressed', String(editor.isActive(on)));
      link.setAttribute('aria-pressed', String(editor.isActive('link')));
    },
  });

  const now = () =>
    editor.isEmpty
      ? ''
      : editor
          .getMarkdown()
          // Its empty lines would be "&nbsp;".
          .replace(/^&nbsp;$/gm, '')
          .replace(/\n{3,}/g, '\n\n')
          // The wiki doesn't read this one as escaped.
          .replace(/(?<!\\)((?:\\\\)*)\\~/g, '$1~')
          .trim();
  /** The field as it was filled in, and what the editor makes of that: put back so, nothing is changed. */
  let first = { value: '', markdown: false, shown: '' };
  function write() {
    const text = now();
    const same = text === first.shown;
    field.value = same ? first.value : text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    changed(same ? first.markdown : true);
    drawPreview();
  }

  const setMarkdown = (text: string) => {
    // What the editor has no place for stays as words: tags, code, tables and crossed-out text. It would be left out.
    const ours = text
      .replace(/<(?=[a-z/!?])/gi, '&lt;')
      .replace(/^(?: {4,}|\t+)/gm, '   ')
      .replace(/^\s*```.*$/gm, '')
      .replace(/(?<!\\)[`|~]/g, '\\$&')
      // It has two sizes of headings.
      .replace(/^#(?=\s)/gm, '##')
      .replace(/^#{4,6}(?=\s)/gm, '###');
    const read = editor.markdown?.parse(ours) ?? { type: 'doc', content: [] };
    const [doc] = known(read);
    editor.commands.setContent(doc?.content?.length ? doc : null, { emitUpdate: false });
  };
  function readRaw() {
    setMarkdown(raw.value);
    write();
  }
  raw.addEventListener('input', (event) => {
    event.stopPropagation();
    readRaw();
  });
  raw.addEventListener('paste', (event) => take(event, event.clipboardData));
  raw.addEventListener('drop', (event) => take(event, event.dataTransfer));

  /** As the wiki draws it (rich-text.tsx there). */
  function draw(node: JSONContent): Node | string {
    if (node.type === 'text')
      return (node.marks ?? []).reduce<Node | string>((inside, { type, attrs }) => {
        const mark = document.createElement(TAGS[type] ?? 'span');
        if (mark instanceof HTMLAnchorElement && isLink(String(attrs?.href))) {
          mark.href = String(attrs?.href);
          mark.target = '_blank';
          mark.rel = 'noopener nofollow';
        }
        mark.append(inside);
        return mark;
      }, node.text ?? '');
    if (node.type === 'image') {
      const figure = make('figure');
      const src = photos.see(idIn(node.attrs?.src) ?? '');
      const picture = document.createElement(src ? 'img' : 'span');
      if (picture instanceof HTMLImageElement) {
        picture.src = src ?? '';
        picture.alt = node.attrs?.alt ?? '';
      } else picture.textContent = 'A picture that is on the wiki';
      figure.append(picture);
      if (node.attrs?.alt) {
        const caption = make('figcaption');
        caption.textContent = node.attrs.alt;
        figure.append(caption);
      }
      return figure;
    }
    const one = document.createElement(TAGS[node.type ?? ''] ?? 'div');
    if (one instanceof HTMLOListElement) one.start = node.attrs?.start ?? 1;
    one.append(...(node.content ?? []).map(draw));
    return one;
  }
  function drawPreview() {
    if (preview.hidden) return;
    const title = make('p', 'title');
    title.textContent = 'Preview';
    const nothing = make('p');
    nothing.textContent = 'Nothing written yet.';
    preview.replaceChildren(title, ...(editor.isEmpty ? [nothing] : (editor.getJSON().content ?? []).map(draw)));
  }

  const button = (name: string, inside: string, run: () => void) => {
    const one = make('button');
    one.type = 'button';
    one.innerHTML = inside;
    one.title = name;
    one.setAttribute('aria-label', name);
    // The text keeps the focus.
    one.addEventListener('mousedown', (event) => event.preventDefault());
    one.addEventListener('click', run);
    return one;
  };
  bar.append(...TOOLS.map(({ name, icon: inside, run }) => button(name, icon(inside), () => run(editor))));

  // The link's address is asked for in the page: a browser's own question box cannot say what is wrong.
  const asking = make('div', 'asking');
  asking.hidden = true;
  const address = make('input');
  address.type = 'url';
  address.placeholder = 'https://';
  address.setAttribute('aria-label', 'Web address');
  const unset = button('Remove the link', 'Remove', () => {
    asking.hidden = true;
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
  });
  asking.append(address, button('Add the link', 'Add link', setLink), unset);
  const link = button('Link', icon(LINK), () => {
    asking.hidden = !asking.hidden;
    if (asking.hidden) return;
    address.value = editor.getAttributes('link').href ?? '';
    unset.hidden = !address.value;
    address.focus();
  });
  function setLink() {
    let href = address.value.trim();
    if (/^[^\s:/]+\.[^\s]+$/.test(href)) href = `https://${href}`;
    if (!isLink(href)) return say('That isn’t a web address. It should look like https://example.org.');
    say('');
    asking.hidden = true;
    if (editor.state.selection.empty && !editor.isActive('link'))
      editor.chain().focus().insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
    else editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
  }
  address.addEventListener('keydown', (event) => {
    // Enter must not send the form.
    if (event.key === 'Enter') {
      event.preventDefault();
      setLink();
    } else if (event.key === 'Escape') {
      asking.hidden = true;
      editor.commands.focus();
    }
  });
  // It is not an answer of the form.
  address.addEventListener('input', (event) => event.stopPropagation());

  const markdown = button('Write in Markdown', 'M↓', () => writeRaw(raw.hidden));
  markdown.className = 'markdown';
  function writeRaw(on: boolean, focus = true) {
    if (on) raw.value = now();
    raw.hidden = !on;
    place.hidden = on;
    asking.hidden = true;
    for (const one of bar.children) if (one !== markdown) (one as HTMLElement).hidden = on;
    markdown.setAttribute('aria-pressed', String(on));
    if (!focus) return;
    if (on) raw.focus();
    else editor.commands.focus();
  }
  bar.append(link, markdown);

  const foot = make('div', 'below');
  const files = make('input');
  files.type = 'file';
  files.accept = 'image/*';
  files.multiple = true;
  files.hidden = true;
  files.addEventListener('change', (event) => {
    event.stopPropagation();
    const chosen = [...(files.files ?? [])];
    files.value = '';
    addPictures(chosen);
  });
  const look = button('Preview', `${icon(EYE)} Preview`, () => {
    preview.hidden = !preview.hidden;
    look.setAttribute('aria-pressed', String(!preview.hidden));
    drawPreview();
  });
  look.setAttribute('aria-pressed', 'false');
  const photo = button('Photo', `${icon(PHOTO)} Photo`, () => files.click());
  photo.title = 'Add pictures from files, or paste them into the text';
  foot.append(photo, look, files);

  root.append(bar, asking, place, raw, preview, says, foot);
  field.after(root);
  field.hidden = true;
  label?.addEventListener('click', () => (raw.hidden ? editor.commands.focus() : raw.focus()));

  return {
    /** Shows what the field has now. It stays as it is until somebody edits it. */
    load(markdown: boolean) {
      say('');
      writeRaw(false, false);
      const text = field.value;
      if (markdown) setMarkdown(text);
      else
        editor.commands.setContent(
          text
            .split('\n')
            .filter((line) => line.trim())
            .map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line.trim() }] })),
          { emitUpdate: false },
        );
      root.classList.toggle('empty', editor.isEmpty);
      first = { value: text, markdown, shown: now() };
      drawPreview();
    },
  };
}
