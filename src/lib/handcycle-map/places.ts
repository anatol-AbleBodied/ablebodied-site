/**
 * What the handcycle map draws. The folding and spacing of pins is the SCI
 * Club's map code (TheSciClub, src/routes/map/places.ts), for organizations only.
 */

/** An organization in src/data/handcycle-map.json. */
export interface Organization {
  id: string;
  name: string;
  /** A handcycling program, a maker of handcycles, or of other adaptive equipment. */
  type: 'program' | 'maker' | 'equipment';
  /** Absent: listed under "Not on the map". */
  latitude?: number;
  longitude?: number;
  /** False: at its city's middle, not its address. */
  exact?: boolean;
  street?: string;
  city?: string;
  /** State or province. */
  region?: string;
  country?: string;
  phone?: string;
  website?: string;
  /** Its page on wiki.ablebodied.org. */
  wiki?: string;
  offers?: ('lessons' | 'rentals' | 'events')[];
  /** What a rider finds there. */
  cycling?: string;
  about?: string;
  /** How this maker's handcycles begin in a program's `handcycles`. */
  brand?: string;
  /** Those it has (a program: make, then model if known) or makes (a maker: model). */
  handcycles?: string[];
  /** Other kinds of equipment it makes. */
  makes?: string[];
}

/** Below this zoom, one bubble a state; from it, bubbles by distance. */
export const STATES_APART_FROM = 5;
/** Below this zoom even states would cover each other, and near ones are gathered. */
export const STATES_FROM = 3;

export type Placed = Organization & { latitude: number; longitude: number };

/** `name` is this handcycle, a version of it, or this make's. */
export const isOf = (name: string, handcycle: string) =>
  name === handcycle || name.startsWith(`${handcycle} `);

/** A program that has this handcycle or make, or whoever makes it. */
export const hasHandcycle = (o: Organization, handcycle: string) =>
  o.type === 'program'
    ? (o.handcycles ?? []).some((name) => isOf(name, handcycle))
    : o.brand !== undefined && isOf(handcycle, o.brand);

export const isPlaced = (o: Organization): o is Placed =>
  typeof o.latitude === 'number' && typeof o.longitude === 'number';

interface Feature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: {
    key: string;
    count: number;
    /** Exact: a tapped feature's own geometry is rounded to its tile. */
    longitude: number;
    latitude: number;
    category?: string;
    label?: string;
    /** What folds it into one bubble when zoomed out: a US state, else a country. */
    state?: string;
    point_count?: number;
    /** The zoom at which a bubble comes apart. */
    opens?: number;
    west?: number;
    south?: number;
    east?: number;
    north?: number;
  };
}

export interface Features {
  type: 'FeatureCollection';
  features: Feature[];
}

/** One point on the map and everybody at it. */
export interface Spot {
  key: string;
  latitude: number;
  longitude: number;
  organizations: Placed[];
}

export function spotsOf(organizations: Placed[]): Spot[] {
  const spots = new Map<string, Spot>();
  for (const organization of organizations) {
    const { latitude, longitude } = organization;
    const key = `${latitude},${longitude}`;
    const spot = spots.get(key);
    if (spot) spot.organizations.push(organization);
    else spots.set(key, { key, latitude, longitude, organizations: [organization] });
  }
  return [...spots.values()];
}

const LABEL_MAX = 18;

/** A name short enough to sit under its mark: cut at a word where it can. */
export function shortLabel(name: string, max = LABEL_MAX): string {
  if (name.length <= max) return name;
  const cut = name.slice(0, max - 1);
  const atWord = cut.lastIndexOf(' ');
  return `${(atWord >= max / 2 ? cut.slice(0, atWord) : cut).trimEnd()}…`;
}

/** One organization's name; for several at one place, their town. */
function labelOf(organizations: Placed[], first: Placed): string {
  return organizations.length === 1 ? shortLabel(first.name) : shortLabel(first.city ?? '');
}

export function featuresOf(spots: Spot[]): Features {
  return {
    type: 'FeatureCollection',
    features: spots.map(({ key, latitude, longitude, organizations }) => {
      const [first] = [...organizations].sort((a, b) => a.name.localeCompare(b.name));
      const state = first?.country === 'USA' ? first.region : first?.country;
      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [longitude, latitude] },
        properties: {
          key,
          count: organizations.length,
          longitude,
          latitude,
          ...(first ? { category: first.type, label: labelOf(organizations, first) } : {}),
          ...(state ? { state } : {}),
        },
      };
    }),
  };
}

/**
 * One bubble a state (or country), at the middle of its places, for far out:
 * bubbles by distance alone fold neighbouring states together. A state with
 * one point stays itself.
 */
export function foldByState(data: Features): Features {
  const byState = new Map<string, Feature[]>();
  const alone: Feature[] = [];
  for (const point of data.features) {
    const { state } = point.properties;
    if (!state) alone.push(point);
    else byState.set(state, [...(byState.get(state) ?? []), point]);
  }
  const bubbles = [...byState].flatMap(([state, points]): Feature[] => {
    const [only] = points;
    if (only && points.length === 1) return [only];
    const lngs = points.map((point) => point.properties.longitude);
    const lats = points.map((point) => point.properties.latitude);
    const count = points.reduce((sum, point) => sum + point.properties.count, 0);
    const middle = (of: (point: Feature) => number) =>
      points.reduce((sum, point) => sum + of(point) * point.properties.count, 0) / count;
    const longitude = middle((point) => point.properties.longitude);
    const latitude = middle((point) => point.properties.latitude);
    return [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [longitude, latitude] },
        properties: {
          key: `state:${state}`,
          label: state,
          count,
          longitude,
          latitude,
          state,
          point_count: points.length,
          opens: STATES_APART_FROM,
          west: Math.min(...lngs),
          south: Math.min(...lats),
          east: Math.max(...lngs),
          north: Math.max(...lats),
        },
      },
    ];
  });
  return { type: 'FeatureCollection', features: [...bubbles, ...alone] };
}

export const WORLD_AT_ZOOM_0 = 512;

/** For farthest out: marks that would cover each other at this zoom become one bubble. */
export function gather(data: Features, zoom: number, width: number, height: number): Features {
  const world = WORLD_AT_ZOOM_0 * 2 ** zoom;
  const y = (lat: number) =>
    (0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * world;
  const touch = (a: Feature, b: Feature) =>
    (Math.abs(a.properties.longitude - b.properties.longitude) / 360) * world < width &&
    Math.abs(y(a.properties.latitude) - y(b.properties.latitude)) < height;
  const marks = [...data.features].sort((a, b) => b.properties.count - a.properties.count);
  for (let i = 0; i < marks.length; i++) {
    for (let j = i + 1; j < marks.length; j++) {
      const a = marks[i];
      const b = marks[j];
      if (!a || !b || !touch(a, b)) continue;
      marks[i] = joined(a, b);
      marks.splice(j, 1);
      // It moved: look again at everything it might now cover.
      i = -1;
      break;
    }
  }
  return { type: 'FeatureCollection', features: marks };
}

function joined({ properties: a }: Feature, { properties: b }: Feature): Feature {
  const count = a.count + b.count;
  const longitude = (a.longitude * a.count + b.longitude * b.count) / count;
  const latitude = (a.latitude * a.count + b.latitude * b.count) / count;
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [longitude, latitude] },
    properties: {
      key: `${a.key}+${b.key}`,
      count,
      longitude,
      latitude,
      point_count: (a.point_count ?? 1) + (b.point_count ?? 1),
      opens: STATES_FROM,
      west: Math.min(a.west ?? a.longitude, b.west ?? b.longitude),
      south: Math.min(a.south ?? a.latitude, b.south ?? b.latitude),
      east: Math.max(a.east ?? a.longitude, b.east ?? b.longitude),
      north: Math.max(a.north ?? a.latitude, b.north ?? b.latitude),
    },
  };
}

/**
 * The same marks moved just far enough apart to read and tap at this zoom,
 * never more than `reach` pixels from their place. Only where they are drawn:
 * their properties keep the true point. `middle` is how far below its place a
 * mark's own middle is, name included: a pin stands on it, a circle sits over it.
 */
export function apart(
  data: Features,
  zoom: number,
  width: number,
  height: number,
  reach: number,
  middle: (count: number) => number = () => 0,
): Features {
  const world = WORLD_AT_ZOOM_0 * 2 ** zoom;
  const toPixels = ([lng, lat]: [number, number]): [number, number] => [
    ((lng + 180) / 360) * world,
    (0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)) * world,
  ];
  const toPlace = ([x, y]: [number, number]): [number, number] => [
    (x / world) * 360 - 180,
    (Math.atan(Math.exp((0.5 - y / world) * 2 * Math.PI)) * 360) / Math.PI - 90,
  ];
  const from = data.features.map((point) => toPixels(point.geometry.coordinates));
  const at = from.map(([x, y]): [number, number] => [x, y]);
  const middles = data.features.map((point) => middle(point.properties.count));
  const within = (mark: [number, number], start: [number, number] | undefined) => {
    if (!start) return;
    const off = Math.hypot(mark[0] - start[0], mark[1] - start[1]);
    if (off <= reach) return;
    mark[0] = start[0] + ((mark[0] - start[0]) * reach) / off;
    mark[1] = start[1] + ((mark[1] - start[1]) * reach) / off;
  };
  for (let round = 0; round < 60; round++) {
    let moved = false;
    for (const [i, a] of at.entries()) {
      for (const [j, b] of at.entries()) {
        if (j <= i) continue;
        const dx = b[0] - a[0];
        const dy = b[1] + (middles[j] ?? 0) - a[1] - (middles[i] ?? 0);
        const across = width - Math.abs(dx);
        const down = height - Math.abs(dy);
        if (across <= 0 || down <= 0) continue;
        moved = true;
        const axis = across <= down ? 0 : 1;
        const push = (Math.min(across, down) / 2) * ((axis === 0 ? dx : dy) < 0 ? -1 : 1);
        a[axis] -= push;
        b[axis] += push;
        within(a, from[i]);
        within(b, from[j]);
      }
    }
    if (!moved) break;
  }
  return {
    type: 'FeatureCollection',
    features: data.features.map((point, index) => {
      const pixels = at[index];
      return pixels
        ? { ...point, geometry: { type: 'Point', coordinates: toPlace(pixels) } }
        : point;
    }),
  };
}
