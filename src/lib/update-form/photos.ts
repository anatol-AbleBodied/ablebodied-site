/** The photos somebody adds to an update: chosen, made small enough to send, shown, and taken out again. */

/** Sent a few at a time: scripts/update-form.gs takes 8. */
export const MOST = 24;
const LONG_SIDE = 2000;

/** What is sent: a JPEG in base64. */
export interface Photo {
  data: string;
  width: number;
  height: number;
  /** What it shows, such as one of an organization's handcycles. */
  of: string;
  description: string;
}

/** Drawing it again makes any kind a JPEG, turns it upright, and leaves out where it was taken. */
async function smaller(file: Blob): Promise<Pick<Photo, 'data' | 'width' | 'height'>> {
  const picture = new Image();
  picture.src = URL.createObjectURL(file);
  try {
    await picture.decode();
    const scale = Math.min(1, LONG_SIDE / Math.max(picture.naturalWidth, picture.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(picture.naturalWidth * scale);
    canvas.height = Math.round(picture.naturalHeight * scale);
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    // Behind a see-through one, which a JPEG would make black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
    if (!data) throw new Error('Empty');
    return { data, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(picture.src);
  }
}

/** One that was chosen, and the handcycle it was added beside, or '' for the "Photos" part. */
type Chosen = Photo & { at: string };
/** Where photos are added and shown. */
interface Place {
  /** A paste while the focus is in here is for this one. */
  around: HTMLElement;
  input: HTMLInputElement;
  list: HTMLElement;
  says: HTMLElement;
}

/**
 * Runs the "Photos" part of src/pages/update.astro, and "Add photos" beside each handcycle.
 * `beside` names the handcycles that have one now.
 */
export function photos(part: HTMLElement, beside: () => string[]) {
  const rest = part.querySelector('.with-photos') as HTMLElement;
  const own: Place = {
    around: part,
    input: part.querySelector('input[type="file"]') as HTMLInputElement,
    list: part.querySelector('ul') as HTMLElement,
    says: part.querySelector('.says') as HTMLElement,
  };
  const rows = new Map<string, Place>();
  let chosen: Chosen[] = [];
  /** What the next ones show, until somebody says otherwise. */
  let usual = '';
  /** Counts the times it was emptied: a photo still being read then belongs to another update. */
  let round = 0;
  let reading = Promise.resolve();

  /** Those of a handcycle that was taken out are kept, in the "Photos" part. */
  const placeOf = (at: string) => (beside().includes(at) && rows.get(at)) || own;

  function tile(photo: Chosen, index: number, place: Place) {
    const item = document.createElement('li');
    const picture = document.createElement('img');
    picture.src = `data:image/jpeg;base64,${photo.data}`;
    picture.alt = `Photo ${index + 1}`;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Remove photo ${index + 1}${place === own ? '' : ` of ${photo.of}`}`);
    remove.addEventListener('click', () => {
      chosen = chosen.filter((one) => one !== photo);
      place.says.textContent = '';
      show();
      place.input.focus();
    });
    const says = document.createElement('input');
    says.type = 'text';
    says.maxLength = 200;
    says.value = photo.description;
    says.placeholder = 'Description';
    says.setAttribute('aria-label', `Description of photo ${index + 1}, optional`);
    says.addEventListener('input', () => (photo.description = says.value.trim()));
    item.append(picture, remove, says);
    // Of a handcycle that was taken out.
    if (place === own && photo.at) {
      const of = document.createElement('small');
      of.textContent = photo.of;
      item.append(of);
    }
    return item;
  }

  function show() {
    for (const place of [own, ...rows.values()])
      place.list.replaceChildren(
        ...chosen.filter(({ at }) => placeOf(at) === place).map((photo, index) => tile(photo, index, place)),
      );
    rest.hidden = !chosen.length;
  }

  async function add(files: File[], at: string) {
    // Out of the list since: then it is a photo like any other.
    const of = at || usual;
    const now = round;
    const failed: string[] = [];
    let extra = false;
    placeOf(at).says.textContent = 'Getting them ready…';
    for (const file of files) {
      if (chosen.length >= MOST) {
        extra = true;
        break;
      }
      try {
        const photo = await smaller(file);
        if (now !== round) return;
        chosen.push({ ...photo, of, description: '', at });
        show();
      } catch {
        failed.push(file.name);
      }
    }
    if (now !== round) return;
    placeOf(at).says.textContent = [
      failed.length ? `We couldn’t open ${failed.join(', ')}. Please try a JPEG or PNG.` : '',
      extra ? `You can send up to ${MOST} photos at a time.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  const queue = (files: File[], at: string) => (reading = reading.then(() => add(files, at)));

  /** By file, or with "Paste a photo". */
  function listen({ input, says }: Place, paste: HTMLButtonElement, at: string) {
    input.addEventListener('change', () => {
      const files = [...(input.files ?? [])];
      // So that the same one can be chosen again after it was taken out.
      input.value = '';
      queue(files, at);
    });
    paste.hidden = !navigator.clipboard?.read;
    paste.addEventListener('click', async () => {
      try {
        const files: File[] = [];
        for (const item of await navigator.clipboard.read()) {
          const type = item.types.find((one) => one.startsWith('image/'));
          if (type) files.push(new File([await item.getType(type)], 'the pasted photo', { type }));
        }
        if (files.length) queue(files, at);
        else says.textContent = 'There is no photo to paste. Copy one first.';
      } catch {
        // Not allowed, or nothing there.
        says.textContent = 'We couldn’t paste. Copy a photo first, and allow pasting if you are asked.';
      }
    });
  }
  listen(own, part.querySelector('.paste') as HTMLButtonElement, '');

  /** Where somebody was last, for a paste with the keyboard. */
  let last = '';
  document.addEventListener('focusin', ({ target }) => {
    if (own.around.contains(target as Node)) last = '';
    for (const [name, { around }] of rows) if (around.contains(target as Node)) last = name;
  });
  document.addEventListener('paste', (event) => {
    const pictures = [...(event.clipboardData?.files ?? [])].filter(({ type }) => type.startsWith('image/'));
    if (!pictures.length || part.closest('[hidden]')) return;
    // Copied from a page or document: the words are what a text field wants.
    const typing = event.target instanceof Element && event.target.closest('input[type="text"], textarea');
    if (typing && event.clipboardData?.types.includes('text/plain')) return;
    event.preventDefault();
    const at = beside().includes(last) ? last : '';
    queue(pictures, at);
    placeOf(at).list.scrollIntoView({ block: 'nearest' });
  });

  return {
    /** "Add photos" for this handcycle, with those it has. */
    row(name: string): HTMLElement {
      const row = document.createElement('div');
      row.className = 'photos-of';
      const label = document.createElement('label');
      label.className = 'add';
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.multiple = true;
      input.setAttribute('aria-label', `Add photos of the ${name}`);
      label.append(input, 'Add photos');
      const paste = document.createElement('button');
      paste.type = 'button';
      paste.className = 'add paste';
      paste.textContent = 'Paste a photo';
      paste.setAttribute('aria-label', `Paste a photo of the ${name}`);
      const says = document.createElement('p');
      says.className = 'says';
      says.setAttribute('role', 'status');
      const list = document.createElement('ul');
      list.className = 'photo-list';
      list.setAttribute('aria-label', `Photos of the ${name}`);
      row.append(label, paste, says, list);
      const place = { around: row, input, list, says };
      rows.set(name, place);
      listen(place, paste, name);
      return row;
    },
    show,
    /** A typed name is corrected: its photos stay with it. */
    rename(from: string, to: string) {
      for (const photo of chosen) if (photo.at === from) photo.at = photo.of = to;
    },
    /** Once the last ones are ready. */
    chosen: async (): Promise<Photo[]> => {
      await reading;
      return chosen;
    },
    /** These arrived. */
    sent(photos: Photo[]) {
      chosen = chosen.filter((one) => !photos.includes(one));
      show();
    },
    /** Names what the photos added from now on show. */
    of(item: string) {
      usual = item;
    },
    clear() {
      round += 1;
      chosen = [];
      usual = '';
      own.says.textContent = '';
      for (const field of rest.querySelectorAll('input')) {
        if (field.type === 'checkbox') field.checked = false;
        else field.value = '';
      }
      show();
    },
  };
}
