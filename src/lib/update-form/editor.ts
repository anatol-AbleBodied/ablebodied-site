/**
 * The text editor of "About it". It keeps Markdown in the field it stands for: headings, bold, italic,
 * links, lists, and pictures as ![description](photo:ID), whose photos are sent with the update.
 * Loaded when an organization is chosen, because it is large.
 */
import { Editor } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { Markdown } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';

interface Photos {
  /** Adds them to the update and gives their ids. */
  add(files: File[], says: (text: string) => void): Promise<string[]>;
  /** The address to show one at. Absent: it was sent before, and is on the wiki. */
  see(id: string): string | undefined;
}

const TOOLS: { name: string; label: string; run: (editor: Editor) => void; on?: [string, object?] }[] = [
  { name: 'Heading', label: 'Heading', run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), on: ['heading'] },
  { name: 'Bold', label: '<b>B</b>', run: (e) => e.chain().focus().toggleBold().run(), on: ['bold'] },
  { name: 'Italic', label: '<i>I</i>', run: (e) => e.chain().focus().toggleItalic().run(), on: ['italic'] },
  { name: 'Bulleted list', label: '• List', run: (e) => e.chain().focus().toggleBulletList().run(), on: ['bulletList'] },
  { name: 'Numbered list', label: '1. List', run: (e) => e.chain().focus().toggleOrderedList().run(), on: ['orderedList'] },
];

/** In Markdown a bracket would end the description. */
const plain = (text: string) => text.replaceAll('[', '(').replaceAll(']', ')').replace(/[\\\n]/g, ' ');
const isLink = (text: string) => /^https?:\/\/[^\s"<>()]+$/.test(text);

export function edit(field: HTMLTextAreaElement, photos: Photos, changed: () => void) {
  const root = document.createElement('div');
  root.className = 'editor';
  const bar = document.createElement('div');
  bar.className = 'tools';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Format the text');
  const place = document.createElement('div');
  const says = document.createElement('p');
  says.className = 'says';
  says.setAttribute('role', 'status');
  const say = (text: string) => (says.textContent = text);

  const Picture = Image.extend({
    // Never one from another site.
    parseHTML: () => [{ tag: 'img[src^="photo:"]' }],
    addNodeView:
      () =>
      ({ node, getPos, editor }) => {
        const figure = document.createElement('figure');
        figure.contentEditable = 'false';
        const src = photos.see(String(node.attrs.src).slice('photo:'.length));
        const shown = document.createElement(src ? 'img' : 'span');
        if (shown instanceof HTMLImageElement) {
          shown.src = src ?? '';
          shown.alt = '';
        } else shown.textContent = 'A picture that is on the wiki';
        const alt = document.createElement('input');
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
        const remove = document.createElement('button');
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
    const ids = await photos.add(files, say);
    if (ids.length)
      editor
        .chain()
        .focus()
        // After what is selected, not in its place.
        .insertContentAt(editor.state.selection.to, [
          ...ids.map((id) => ({ type: 'image', attrs: { src: `photo:${id}` } })),
          { type: 'paragraph' },
        ])
        .run();
  }
  const picturesIn = (data: DataTransfer | null) =>
    [...(data?.files ?? [])].filter(({ type }) => type.startsWith('image/'));

  const editor = new Editor({
    element: place,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        blockquote: false,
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
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': `${field.id}-label` },
      handlePaste(_, event) {
        const files = picturesIn(event.clipboardData);
        // Copied from a document: its words, not a picture of them.
        if (!files.length || event.clipboardData?.types.includes('text/plain')) return false;
        event.preventDefault();
        addPictures(files);
        return true;
      },
      handleDrop(_, event) {
        const files = picturesIn(event.dataTransfer);
        if (!files.length) return false;
        event.preventDefault();
        addPictures(files);
        return true;
      },
    },
    onUpdate() {
      // Its empty lines would be "&nbsp;".
      field.value = editor.isEmpty
        ? ''
        : editor
            .getMarkdown()
            .replace(/^&nbsp;$/gm, '')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
      field.dispatchEvent(new Event('input', { bubbles: true }));
      changed();
    },
    onTransaction: ({ editor }) => {
      for (const [index, { on }] of TOOLS.entries())
        bar.children[index]?.setAttribute('aria-pressed', String(on ? editor.isActive(...on) : false));
      link.setAttribute('aria-pressed', String(editor.isActive('link')));
    },
  });

  const tool = (name: string, label: string) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = label;
    button.title = name;
    button.setAttribute('aria-label', name);
    return button;
  };
  for (const { name, label, run } of TOOLS) {
    const button = tool(name, label);
    // The text keeps the focus.
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', () => run(editor));
    bar.append(button);
  }

  // The link's address is asked for in the page: a browser's own question box cannot say what is wrong.
  const link = tool('Link', 'Link');
  const asking = document.createElement('div');
  asking.className = 'asking';
  asking.hidden = true;
  const address = document.createElement('input');
  address.type = 'url';
  address.placeholder = 'https://';
  address.setAttribute('aria-label', 'Address of the link');
  const set = tool('Set the link', 'Set');
  const unset = tool('Remove the link', 'Remove');
  asking.append(address, set, unset);
  link.addEventListener('click', () => {
    asking.hidden = !asking.hidden;
    if (asking.hidden) return;
    address.value = editor.getAttributes('link').href ?? '';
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
  set.addEventListener('click', setLink);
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
  unset.addEventListener('click', () => {
    asking.hidden = true;
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
  });

  const picture = document.createElement('label');
  picture.className = 'tool';
  picture.title = 'Add pictures from files, or paste them into the text';
  const files = document.createElement('input');
  files.type = 'file';
  files.accept = 'image/*';
  files.multiple = true;
  files.setAttribute('aria-label', 'Add pictures to the text');
  files.addEventListener('change', () => {
    const chosen = [...(files.files ?? [])];
    files.value = '';
    addPictures(chosen);
  });
  picture.append(files, 'Picture');
  bar.append(link, picture);

  root.append(bar, asking, place, says);
  field.after(root);
  field.hidden = true;

  return {
    /** Shows what the field has now. It stays as it is until somebody edits it. */
    load(markdown: boolean) {
      say('');
      asking.hidden = true;
      const text = field.value;
      if (markdown) editor.commands.setContent(text, { contentType: 'markdown', emitUpdate: false });
      else
        editor.commands.setContent(
          text
            .split('\n')
            .filter((line) => line.trim())
            .map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line.trim() }] })),
          { emitUpdate: false },
        );
    },
  };
}
