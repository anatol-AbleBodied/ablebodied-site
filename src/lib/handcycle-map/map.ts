import 'maplibre-gl/dist/maplibre-gl.css';
import {
  type GeoJSONSource,
  LngLat,
  LngLatBounds,
  Map as MapLibreMap,
  type MapMouseEvent,
  Marker,
  MercatorCoordinate,
  setWorkerUrl,
  type TransformConstrainFunction,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import data from '../../data/handcycle-map.json';
import {
  addLayers,
  CLOSEST,
  fitSpread,
  LAYER_IDS,
  pick,
  SOURCE,
  STATE_HEIGHT,
  STATE_REACH,
  STATE_SOURCE,
  STATE_WIDTH,
  stateMiddle,
  TYPES,
} from './layers';
import {
  apart,
  featuresOf,
  foldByState,
  gather,
  hasHandcycle,
  isPlaced,
  type Organization,
  type Placed,
  STATES_APART_FROM,
  STATES_FROM,
  spotsOf,
  WORLD_AT_ZOOM_0,
} from './places';

/**
 * The handcycle map's page: the map, its filters and its panel. Works like the
 * SCI Club's (TheSciClub, src/routes/map/club-map.tsx), for organizations only.
 */

setWorkerUrl(workerUrl);

const ORGANIZATIONS = [...(data as Organization[])].sort((a, b) => a.name.localeCompare(b.name));
const STYLE = 'https://tiles.openfreemap.org/styles/positron';
/** Half a 44px target around a tap. */
const REACH = 22;

const framed = window.self !== window.top;
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const find = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`No #${id}`);
  return element as T;
};
const mapBox = find('map');
const areaButton = find<HTMLButtonElement>('area');
const unplacedButton = find<HTMLButtonElement>('unplaced');
const clearButton = find<HTMLButtonElement>('clear');
const locateButton = find<HTMLButtonElement>('locate');
const notice = find('notice');
const panel = find('panel');
const panelTitle = find('panel-title');
const panelBody = find('panel-body');
const panelBack = find<HTMLButtonElement>('panel-back');

// What the filters keep.

const types = new Set<string>(TYPES.map((type) => type.id));
const offers = new Set<string>();
const handcycle = find<HTMLSelectElement>('handcycle');
const typeButtons = document.querySelectorAll<HTMLButtonElement>('[data-type]');
const offerButtons = document.querySelectorAll<HTMLButtonElement>('[data-offer]');
const isOn = (button: HTMLButtonElement) => button.getAttribute('aria-pressed') === 'true';

const isType = (o: Organization) => types.has(o.type);
const isOffering = (o: Organization) =>
  [...offers].every((offer) => o.offers?.some((each) => each === offer));
const isRiding = (o: Organization) => !handcycle.value || hasHandcycle(o, handcycle.value);

const shown = (): Organization[] =>
  ORGANIZATIONS.filter((o) => isType(o) && isOffering(o) && isRiding(o));

const isFiltered = () => types.size < TYPES.length || offers.size > 0 || handcycle.value !== '';

/** Why the filters leave nobody. */
function nobody(): string {
  if (types.size === 0) return 'Programs and makers are all switched off';
  const chosen = [
    ...(types.size < TYPES.length
      ? TYPES.filter((type) => types.has(type.id)).map((type) => type.label)
      : []),
    ...[...offerButtons].filter(isOn).map((button) => button.textContent.trim()),
    ...(handcycle.value ? [handcycle.value] : []),
  ];
  return `No organizations match ${new Intl.ListFormat('en').format(chosen)}`;
}

let placed = shown().filter(isPlaced);

// The panel: one place, everything at a tapped spot, or a list.

interface View {
  title: string;
  organizations: Organization[];
  /** Said above the list. */
  note?: string;
}
let views: View[] = [];
/** The map could not be shown: the panel is the page. */
let noMap = false;
/** What to give the keyboard back to. */
let openedFrom: HTMLElement | null = null;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (text) made.textContent = text;
  return made;
}

function link(href: string, text: string): HTMLAnchorElement {
  const made = element('a', '', text);
  made.href = href;
  if (href.startsWith('http')) {
    made.target = '_blank';
    made.rel = 'noopener';
  }
  return made;
}

const typeOf = (o: Organization) => TYPES.find((type) => type.id === o.type) ?? TYPES[0];
const cityOf = (o: Organization) =>
  [o.city, o.region, o.country === 'USA' ? '' : o.country].filter(Boolean).join(', ');

function tag(o: Organization): HTMLElement {
  const made = element('span', 'tag', typeOf(o).one);
  made.style.setProperty('--type', typeOf(o).color);
  return made;
}

function fact(label: string, items: string[]): HTMLElement[] {
  if (items.length === 0) return [];
  const list = element('ul', 'facts');
  list.append(...items.map((item) => element('li', '', item)));
  return [element('h3', '', label), list];
}

function details(o: Organization): HTMLElement {
  const made = element('div', 'details');
  made.append(tag(o));
  const where = [o.street, cityOf(o)].filter(Boolean).join(', ');
  if (where) made.append(element('p', '', where));
  if (isPlaced(o) && !o.exact)
    made.append(
      element(
        'p',
        'small',
        o.street
          ? 'The pin is near this address, not exactly on it.'
          : 'The pin shows the town, not the address.',
      ),
    );
  const words = { lessons: 'Lessons', rentals: 'Rentals', events: 'Rides and events' };
  if (o.offers?.length) {
    const row = element('p', 'offers');
    row.append(...o.offers.map((offer) => element('span', 'offer', words[offer])));
    made.append(row);
  }
  if (o.cycling) made.append(element('p', '', o.cycling));
  if (o.about) made.append(element('p', '', o.about));
  made.append(
    ...fact(o.type === 'program' ? 'Handcycles they have' : 'Handcycles', o.handcycles ?? []),
    ...fact(o.handcycles?.length ? 'Also makes' : 'Makes', o.makes ?? []),
  );
  const links = element('p', 'links');
  if (o.wiki) links.append(link(o.wiki, 'Wiki page'));
  if (o.website) links.append(link(o.website, 'Website'));
  if (o.phone) links.append(link(`tel:${o.phone.replace(/[^\d+]/g, '')}`, `Call ${o.phone}`));
  if (isPlaced(o)) {
    const query = `${o.name}, ${where}`;
    links.append(
      link(
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
        'Directions',
      ),
    );
  }
  if (links.childElementCount > 0) made.append(links);
  return made;
}

function row(o: Organization): HTMLElement {
  const made = element('li');
  const button = element('button', 'row');
  button.type = 'button';
  button.append(element('strong', '', o.name), tag(o));
  const city = cityOf(o);
  if (city) button.append(element('span', 'small', city));
  button.addEventListener('click', () => {
    views.push({ title: o.name, organizations: [o] });
    draw();
  });
  made.append(button);
  return made;
}

function draw(focus = true): void {
  const view = views.at(-1);
  panel.hidden = !view;
  panelBack.hidden = views.length < 2;
  if (!view) {
    if (openedFrom?.isConnected && !openedFrom.hidden) openedFrom.focus({ preventScroll: true });
    openedFrom = null;
    return;
  }
  panelTitle.textContent = view.title;
  const [only] = view.organizations;
  if (only && view.organizations.length === 1 && view.title === only.name) {
    panelBody.replaceChildren(details(only));
  } else {
    const list = element('ul', 'rows');
    list.append(...view.organizations.map(row));
    panelBody.replaceChildren(...(view.note ? [element('p', 'small', view.note)] : []), list);
  }
  panelBody.scrollTop = 0;
  if (focus) panelTitle.focus({ preventScroll: true });
}

function open(view: View, from: HTMLElement | null): void {
  views = [view];
  openedFrom = from;
  draw();
}

function close(focus = true): void {
  // With no map, the list stays.
  const kept = noMap ? shown() : [];
  const note = kept.length === 0 ? { note: nobody() } : {};
  views = noMap ? [{ title: 'Handcycling organizations', organizations: kept, ...note }] : [];
  draw(focus);
}

const several = (organizations: Organization[]): View => {
  const [only] = organizations;
  return only && organizations.length === 1
    ? { title: only.name, organizations }
    : { title: `${organizations.length} organizations`, organizations };
};

find('panel-close').addEventListener('click', () => close());
panelBack.addEventListener('click', () => {
  views.pop();
  draw();
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && views.length > 0) close();
});

// The filters, the button that counts what is in view, and the list of the rest.

let map: MapLibreMap | null = null;
/** Set once the style is in and the pins can be drawn. */
let ready = false;
let farZoom = STATES_APART_FROM;

const inView = (): Organization[] => {
  if (!map) return placed;
  const bounds = map.getBounds();
  return placed.filter((o) => bounds.contains([o.longitude, o.latitude]));
};

function count(): void {
  const here = inView().length;
  if (here > 0) {
    areaButton.textContent = `${here} ${here === 1 ? 'organization' : 'organizations'} in this area`;
  } else if (!isFiltered()) {
    areaButton.textContent = 'No organizations in this area';
  } else if (placed.length > 0) {
    areaButton.textContent = 'No matches in this area';
  } else {
    areaButton.textContent = unplacedButton.hidden ? nobody() : 'No matches on the map';
  }
  areaButton.disabled = here === 0;
}

function drawPins(): void {
  if (!map || !ready) return;
  const features = featuresOf(spotsOf(placed));
  map.getSource<GeoJSONSource>(SOURCE)?.setData(features);
  const states = foldByState(features);
  map
    .getSource<GeoJSONSource>(STATE_SOURCE)
    ?.setData(
      farZoom < STATES_FROM
        ? gather(states, farZoom, STATE_WIDTH, STATE_HEIGHT)
        : apart(states, farZoom, STATE_WIDTH, STATE_HEIGHT, STATE_REACH, stateMiddle),
    );
}

/** Each choice's count is what choosing it would leave, with the other filters as they are. */
function countChoices(): void {
  const forType = ORGANIZATIONS.filter((o) => isOffering(o) && isRiding(o));
  for (const button of typeButtons) {
    const number = button.querySelector('.count');
    if (number)
      number.textContent = String(forType.filter((o) => o.type === button.dataset.type).length);
  }
  const forHandcycle = ORGANIZATIONS.filter((o) => isType(o) && isOffering(o));
  for (const option of handcycle.options) {
    if (!option.value) continue;
    const having = forHandcycle.filter((o) => hasHandcycle(o, option.value)).length;
    option.textContent = `${option.value} (${having})`;
  }
}

function filter(): void {
  const kept = shown();
  placed = kept.filter(isPlaced);
  const rest = kept.length - placed.length;
  unplacedButton.hidden = rest === 0;
  unplacedButton.textContent = `Not on the map (${rest})`;
  clearButton.hidden = !isFiltered();
  handcycle.classList.toggle('on', handcycle.value !== '');
  countChoices();
  // The keyboard stays on the filter just pressed.
  openedFrom = null;
  close(false);
  drawPins();
  count();
}

for (const button of [...typeButtons, ...offerButtons]) {
  const { type, offer } = button.dataset;
  const [chosen, value] = type ? [types, type] : [offers, offer ?? ''];
  button.addEventListener('click', () => {
    if (!chosen.delete(value)) chosen.add(value);
    button.setAttribute('aria-pressed', String(chosen.has(value)));
    filter();
  });
}

function around(places: Placed[]): LngLatBounds {
  const bounds = new LngLatBounds();
  for (const o of places) bounds.extend([o.longitude, o.latitude]);
  return bounds;
}

handcycle.addEventListener('change', () => {
  filter();
  // Nobody with it in view: show where they are.
  const [first] = placed;
  if (!map || !first || inView().length > 0) return;
  map.fitBounds(around(placed), { padding: 64, maxZoom: 8, linear: true });
});

function clear(): void {
  for (const type of TYPES) types.add(type.id);
  offers.clear();
  handcycle.value = '';
  for (const button of typeButtons) button.setAttribute('aria-pressed', 'true');
  for (const button of offerButtons) button.setAttribute('aria-pressed', 'false');
  filter();
}

clearButton.addEventListener('click', () => {
  clear();
  // The button is gone: the keyboard goes back to the filters.
  handcycle.focus({ preventScroll: true });
});

areaButton.addEventListener('click', () => {
  open({ ...several(inView()), note: 'In the part of the map you are looking at.' }, areaButton);
});
unplacedButton.addEventListener('click', () => {
  open(
    {
      title: 'Not on the map',
      note: 'We couldn’t confirm where these are based.',
      organizations: shown().filter((o) => !isPlaced(o)),
    },
    unplacedButton,
  );
});

// The map.

function say(text: string): void {
  notice.textContent = text;
  notice.hidden = !text;
}

/** No WebGL2, or no answer from the map's server: everything it would show, as a list. */
function listInstead(): void {
  noMap = true;
  document.body.classList.add('no-map');
  say('The map can’t be shown just now, so here is the list.');
  close(false);
}

const EVERYONE = around(ORGANIZATIONS.filter(isPlaced));
/** Room for the marks, and for the buttons over the top of the map. */
const EVERYONE_PADDING = { top: 76, bottom: 40, left: 36, right: 36 };
/** Sea shown past the edge of the world, so a mark near it is whole. */
const PAST_EDGE = 40;

/**
 * Keeps the world in view. MapLibre's own rule also has it fill the map's
 * height, and then a phone can't show everyone at once.
 */
const keepWorld: TransformConstrainFunction = (center, zoom) => {
  const { clientWidth: width, clientHeight: height } = mapBox;
  const farthest = Math.log2(Math.min(width * 0.9, height * 1.6) / WORLD_AT_ZOOM_0);
  const kept = Math.max(zoom, farthest);
  const world = WORLD_AT_ZOOM_0 * 2 ** kept;
  const within = (at: number, size: number) => {
    const half = (size / 2 - PAST_EDGE) / world;
    return half >= 0.5 ? 0.5 : Math.min(Math.max(at, half), 1 - half);
  };
  const { x, y } = MercatorCoordinate.fromLngLat(center);
  const { lng, lat } = new MercatorCoordinate(within(x, width), within(y, height)).toLngLat();
  return { center: new LngLat(lng, lat), zoom: kept };
};

function start(): void {
  try {
    map = new MapLibreMap({
      container: mapBox,
      style: STYLE,
      bounds: EVERYONE,
      fitBoundsOptions: { padding: EVERYONE_PADDING },
      minZoom: -2,
      transformConstrain: keepWorld,
      maxZoom: CLOSEST,
      maxPitch: 0,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      rollEnabled: false,
      renderWorldCopies: false,
      attributionControl: false,
      // On the wiki's page, scrolling past the map must not zoom it.
      cooperativeGestures: framed,
      reduceMotion: still,
      fadeDuration: still ? 0 : 300,
      locale: { 'Map.Title': 'Map of handcycling organizations' },
    });
  } catch {
    listInstead();
    return;
  }
  const made = map;
  made.on('error', ({ error }) => {
    if (!ready && !noMap && 'url' in error && error.url === STYLE) listInstead();
  });
  made.touchZoomRotate.disableRotation();
  made.keyboard.disableRotation();
  made.once('style.load', () => {
    addLayers(made);
    ready = true;
    moved();
    drawPins();
  });

  const moved = () => {
    count();
    const zoom = Math.min(Math.floor(made.getZoom() * 2) / 2, STATES_APART_FROM);
    if (zoom === farZoom) return;
    farZoom = zoom;
    drawPins();
  };
  made.on('moveend', moved);
  made.on('resize', count);
  made.on('movestart', () => {
    if (!noMap) say('');
  });

  const near = ({ x, y }: { x: number; y: number }) =>
    ready
      ? made.queryRenderedFeatures(
          [
            [x - REACH, y - REACH],
            [x + REACH, y + REACH],
          ],
          { layers: LAYER_IDS },
        )
      : [];
  made.on('click', (event: MapMouseEvent) => {
    const hits = near(event.point);
    if (hits.length === 0) {
      close();
      return;
    }
    // A bubble of places apart zooms in around them; one place opens the panel.
    pick(made, hits)
      .then(({ keys, spread, atLeast }) => {
        if (spread) {
          close();
          fitSpread(made, spread, atLeast);
          return;
        }
        const here = placed.filter((o) => keys.has(`${o.latitude},${o.longitude}`));
        if (here.length > 0) open(several(here), made.getCanvas());
      })
      .catch(() => undefined);
  });
  let pointing = 0;
  made.on('mousemove', (event: MapMouseEvent) => {
    pointing ||= requestAnimationFrame(() => {
      pointing = 0;
      made.getCanvas().style.cursor = near(event.point).length > 0 ? 'pointer' : '';
    });
  });

  find('zoom-in').addEventListener('click', () => made.easeTo({ zoom: made.getZoom() + 1 }));
  find('zoom-out').addEventListener('click', () => made.easeTo({ zoom: made.getZoom() - 1 }));

  // Inside another site's page the browser allows it only if that page does.
  const policy = (
    document as Document & { featurePolicy?: { allowsFeature: (name: string) => boolean } }
  ).featurePolicy;
  locateButton.hidden =
    !('geolocation' in navigator) || (framed && !policy?.allowsFeature('geolocation'));
  let here: Marker | null = null;
  locateButton.addEventListener('click', () => {
    say('Finding where you are…');
    // Kept in this page only: never sent, never stored.
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        say('');
        const at: [number, number] = [coords.longitude, coords.latitude];
        here ??= new Marker({ element: element('div', 'here') }).setLngLat(at).addTo(made);
        here.setLngLat(at);
        made.easeTo({ center: at, zoom: Math.max(made.getZoom(), 8) });
      },
      () => {
        say('Couldn’t find where you are. You can move the map by hand.');
      },
      { timeout: 10000, maximumAge: 60000 },
    );
  });
}

find('larger').hidden = !framed;
// Always everyone at first, also when the browser brings the page back as it was left.
clear();
start();
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  clear();
  map?.fitBounds(EVERYONE, { padding: EVERYONE_PADDING, animate: false });
});
