/** The photos somebody adds to an update: chosen, made small enough to send, shown, and taken out again. */

/** As scripts/update-form.gs allows. */
const MOST = 8;
const LONG_SIDE = 2000;

/** What is sent: a JPEG in base64. */
export interface Photo {
  data: string;
  width: number;
  height: number;
  /** What it shows, such as one of an organization's handcycles. */
  of: string;
}

/** Drawing it again makes any kind a JPEG, turns it upright, and leaves out where it was taken. */
async function smaller(file: File): Promise<Omit<Photo, 'of'>> {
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

/** Runs the "Photos" part of src/pages/update.astro. */
export function photos(part: HTMLElement) {
  const input = part.querySelector('input[type="file"]') as HTMLInputElement;
  const list = part.querySelector('ul') as HTMLUListElement;
  const says = part.querySelector('.says') as HTMLElement;
  const rest = part.querySelector('.with-photos') as HTMLElement;
  let chosen: Photo[] = [];
  /** What the next ones show, until somebody says otherwise. */
  let usual = '';
  /** Counts the times it was emptied: a photo still being read then belongs to another update. */
  let round = 0;
  let reading = Promise.resolve();

  function show() {
    list.replaceChildren(
      ...chosen.map((photo, index) => {
        const item = document.createElement('li');
        const picture = document.createElement('img');
        picture.src = `data:image/jpeg;base64,${photo.data}`;
        picture.alt = `Photo ${index + 1}`;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `Remove photo ${index + 1}`);
        remove.addEventListener('click', () => {
          chosen = chosen.filter((one) => one !== photo);
          says.textContent = '';
          show();
          input.focus();
        });
        const shows = document.createElement('input');
        shows.type = 'text';
        shows.maxLength = 120;
        shows.value = photo.of;
        shows.placeholder = 'Which one?';
        shows.setAttribute('list', 'photos-of-list');
        shows.setAttribute('aria-label', `What photo ${index + 1} shows`);
        shows.addEventListener('input', () => (photo.of = shows.value.trim()));
        item.append(picture, remove, shows);
        return item;
      }),
    );
    rest.hidden = !chosen.length;
  }

  async function add(files: File[]) {
    const now = round;
    const failed: string[] = [];
    let extra = false;
    says.textContent = 'Getting them ready…';
    for (const file of files) {
      if (chosen.length >= MOST) {
        extra = true;
        break;
      }
      try {
        const photo = await smaller(file);
        if (now !== round) return;
        chosen.push({ ...photo, of: usual });
        show();
      } catch {
        failed.push(file.name);
      }
    }
    if (now !== round) return;
    says.textContent = [
      failed.length ? `We couldn’t open ${failed.join(', ')}. Please try a JPEG or PNG.` : '',
      extra ? `You can send up to ${MOST} photos at a time.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  }

  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])];
    // So that the same one can be chosen again after it was taken out.
    input.value = '';
    reading = reading.then(() => add(files));
  });

  return {
    /** Once the last ones are ready. */
    chosen: async () => {
      await reading;
      return chosen;
    },
    /** Names what the photos added from now on show. */
    of(item: string) {
      usual = item;
    },
    clear() {
      round += 1;
      chosen = [];
      usual = '';
      says.textContent = '';
      for (const field of rest.querySelectorAll('input')) {
        if (field.type === 'checkbox') field.checked = false;
        else field.value = '';
      }
      show();
    },
  };
}
