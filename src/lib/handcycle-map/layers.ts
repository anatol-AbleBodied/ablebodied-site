import type {
  AddLayerObject,
  ExpressionSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  MapGeoJSONFeature,
} from 'maplibre-gl';

import { STATES_APART_FROM } from './places';

/**
 * The pins, their bubbles and what a tap picks: the SCI Club's map code
 * (TheSciClub, src/routes/map/map-layers.ts), for organizations only.
 */

export const TYPES = [
  {
    id: 'program',
    label: 'Programs',
    one: 'Handcycling program',
    color: '#2e7d32',
    // Two wheels and a frame.
    icon: 'M6 12.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M18 12.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M6 16.5 9.5 9h6l2.5 7.5 M9.5 9 13 16.5H6 M15.5 9 15 5.5h3',
  },
  {
    id: 'maker',
    label: 'Handcycle makers',
    one: 'Handcycle maker',
    color: '#b8500a',
    // A wrench.
    icon: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.5-3.5a6 6 0 0 1-7.9 7.9l-6.5 6.5a2.1 2.1 0 0 1-3-3l6.5-6.5a6 6 0 0 1 7.9-7.9Z',
  },
  {
    id: 'equipment',
    label: 'Other equipment makers',
    one: 'Equipment maker',
    color: '#00738a',
    // A cog, as spokes round a hub.
    icon: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z M12 3v5 M12 16v5 M3 12h5 M16 12h5 M5.6 5.6l3.5 3.5 M14.9 14.9l3.5 3.5 M18.4 5.6l-3.5 3.5 M9.1 14.9l-3.5 3.5',
  },
] as const;

const NAVY = '#102a4c';
const WHITE = '#ffffff';
const SEVERAL = '#3b4252';
const FONT = 'Noto Sans Regular';

export const SOURCE = 'organizations';
export const STATE_SOURCE = 'organizations-states';
/** The closest zoom, where only places at one point share a circle. */
export const CLOSEST = 18;
const PINS = 'organizations';
const NAMES = 'organizations-name';
const atStateLevel = (id: string) => `${id}-states`;
export const LAYER_IDS = [PINS, NAMES].flatMap((id) => [id, atStateLevel(id)]);

const TYPE_PREFIX = 'type-';
const CLUSTER_ICON = 'several';
const ICON_RATIO = 4;
const GROW = 1.35;
const PIN_WIDTH = 26;
const PIN_HEIGHT = 34;
const PIN_HEAD = 13;
const PIN_ICON = 15;
const CIRCLE = 27;
export const STATE_WIDTH = PIN_WIDTH * GROW;
export const STATE_HEIGHT = PIN_HEIGHT * GROW + 16;
/** From a mark's place down to its middle, name included. */
export const stateMiddle = (count: number) =>
  (count > 1 ? 16 : 16 - PIN_HEIGHT * GROW) / 2;
/** Farthest a state's pin is moved for room. */
export const STATE_REACH = 28;

/** A pin for one organization, its tip on the place: its type's colour and icon. */
function drawPin(type: (typeof TYPES)[number]): ImageData | null {
  const canvas = document.createElement('canvas');
  canvas.width = PIN_WIDTH * ICON_RATIO;
  canvas.height = PIN_HEIGHT * ICON_RATIO;
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  pen.scale(ICON_RATIO, ICON_RATIO);
  const middle = PIN_WIDTH / 2;
  const r = 11.5;
  // Where the head's round gives way to the sides that narrow to the tip.
  const turn = 0.5;
  const sideX = r * Math.cos(turn);
  const sideY = PIN_HEAD + r * Math.sin(turn);
  pen.beginPath();
  pen.arc(middle, PIN_HEAD, r, Math.PI - turn, turn);
  pen.quadraticCurveTo(middle + 3.5, 25, middle, PIN_HEIGHT - 1);
  pen.quadraticCurveTo(middle - 3.5, 25, middle - sideX, sideY);
  pen.closePath();
  pen.lineWidth = 1.5;
  pen.lineJoin = 'round';
  pen.fillStyle = type.color;
  pen.strokeStyle = WHITE;
  pen.fill();
  pen.stroke();
  // The icon's 24 by 24 grid, in the middle of the head.
  pen.translate(middle - PIN_ICON / 2, PIN_HEAD - PIN_ICON / 2);
  pen.scale(PIN_ICON / 24, PIN_ICON / 24);
  pen.lineWidth = 2.2;
  pen.lineCap = 'round';
  pen.stroke(new Path2D(type.icon));
  return pen.getImageData(0, 0, canvas.width, canvas.height);
}

/** A circle for several organizations, centred on them; their number is drawn over it. */
function drawCircle(): ImageData | null {
  const canvas = document.createElement('canvas');
  canvas.width = CIRCLE * ICON_RATIO;
  canvas.height = CIRCLE * ICON_RATIO;
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  pen.scale(ICON_RATIO, ICON_RATIO);
  const middle = CIRCLE / 2;
  for (const [radius, color] of [
    [middle, WHITE],
    [middle - 1.5, SEVERAL],
  ] as const) {
    pen.beginPath();
    pen.arc(middle, middle, radius, 0, Math.PI * 2);
    pen.fillStyle = color;
    pen.fill();
  }
  return pen.getImageData(0, 0, canvas.width, canvas.height);
}

const EMPTY = { type: 'FeatureCollection' as const, features: [] };

export function addLayers(map: MapLibreMap): void {
  const images = [
    [CLUSTER_ICON, drawCircle()] as const,
    ...TYPES.map((type) => [TYPE_PREFIX + type.id, drawPin(type)] as const),
  ];
  for (const [id, image] of images) {
    if (image) map.addImage(id, image, { pixelRatio: ICON_RATIO });
  }
  map.addSource(SOURCE, {
    type: 'geojson',
    data: EMPTY,
    cluster: true,
    clusterRadius: 54,
    clusterMaxZoom: CLOSEST - 1,
    // A cluster's count is its places' counts added up.
    clusterProperties: { count: ['+', ['get', 'count']] },
  });
  map.addSource(STATE_SOURCE, { type: 'geojson', data: EMPTY });
  // Together at this zoom, or at the very same place.
  const several: ExpressionSpecification = ['>', ['get', 'count'], 1];
  const layers: AddLayerObject[] = [
    {
      id: PINS,
      type: 'symbol',
      source: SOURCE,
      layout: {
        'icon-anchor': ['case', several, 'center', 'bottom'],
        'icon-size': GROW,
        'icon-image': [
          'case',
          several,
          CLUSTER_ICON,
          ['concat', TYPE_PREFIX, ['get', 'category']],
        ],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'text-field': ['case', several, ['to-string', ['get', 'count']], ''],
        'text-font': [FONT],
        'text-size': 12 * GROW,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
      },
      paint: { 'text-color': WHITE },
    },
    // A name under each mark, dropped where it would run into another.
    {
      id: NAMES,
      type: 'symbol',
      source: SOURCE,
      filter: ['all', ['!', ['has', 'point_count']], ['has', 'label']],
      layout: {
        'text-field': ['get', 'label'],
        'text-font': [FONT],
        'text-size': 12.5,
        'text-anchor': 'top',
        'text-max-width': 9,
        // Clear of the circle, which is centred on the place; a pin ends there. In ems.
        'text-offset': ['case', several, ['literal', [0, 1.35]], ['literal', [0, 0]]],
      },
      paint: {
        'text-color': NAVY,
        'text-halo-color': 'rgba(255,255,255,0.85)',
        'text-halo-width': 1,
        'text-halo-blur': 1,
        'text-translate': [0, 4],
      },
    },
  ];
  for (const layer of layers) {
    // A zoom swaps them with nothing to rebuild, so the map stays smooth.
    map.addLayer({ ...layer, minzoom: STATES_APART_FROM } as AddLayerObject);
    map.addLayer({
      ...layer,
      id: atStateLevel(layer.id),
      source: STATE_SOURCE,
      maxzoom: STATES_APART_FROM,
      ...(layer.id === NAMES ? { filter: ['has', 'label'] } : {}),
    } as AddLayerObject);
  }
}

export type Bounds = [[number, number], [number, number]];

export interface Picked {
  keys: Set<string>;
  /** Around every place under the tap, when a bubble is among them. */
  spread: Bounds | null;
  /** The zoom a state's bubble must reach to come apart; 0 for any other. */
  atLeast: number;
}

/** The bounds of these points, or null when they are all at one place. */
function spreadOf(points: [number, number][]): Bounds | null {
  if (points.length < 2) return null;
  const lngs = points.map((point) => point[0]);
  const lats = points.map((point) => point[1]);
  const west = Math.min(...lngs);
  const east = Math.max(...lngs);
  const south = Math.min(...lats);
  const north = Math.max(...lats);
  if (east - west < 1e-5 && north - south < 1e-5) return null;
  return [
    [west, south],
    [east, north],
  ];
}

interface PinProperties {
  key?: string;
  cluster_id?: number;
  point_count?: number;
  opens?: number;
  longitude?: number;
  latitude?: number;
  west?: number;
  south?: number;
  east?: number;
  north?: number;
}

/** The places under a tap, bubbles opened up. */
export async function pick(map: MapLibreMap, hits: MapGeoJSONFeature[]): Promise<Picked> {
  const keys = new Set<string>();
  const points: [number, number][] = [];
  let clustered = false;
  let atLeast = 0;
  const add = (properties: PinProperties | null | undefined) => {
    if (!properties?.key) return;
    keys.add(properties.key);
    if (properties.longitude !== undefined && properties.latitude !== undefined)
      points.push([properties.longitude, properties.latitude]);
  };
  for (const hit of hits) {
    const properties = hit.properties as PinProperties;
    const { west, south, east, north } = properties;
    if (west !== undefined && south !== undefined && east !== undefined && north !== undefined) {
      clustered = true;
      atLeast = Math.max(atLeast, properties.opens ?? 0);
      points.push([west, south], [east, north]);
    } else if (properties.cluster_id === undefined) {
      add(properties);
    } else {
      clustered = true;
      const leaves = await map
        .getSource<GeoJSONSource>(SOURCE)
        ?.getClusterLeaves(properties.cluster_id, properties.point_count ?? 1000, 0);
      for (const leaf of leaves ?? []) add(leaf.properties as PinProperties | null);
    }
  }
  return { keys, spread: clustered ? spreadOf(points) : null, atLeast };
}

/** Zooms to fit a bubble's places, close enough for them to come apart. */
export function fitSpread(map: MapLibreMap, spread: Bounds, atLeast = 0): void {
  const options = { padding: 64, maxZoom: CLOSEST };
  // A big state on a phone fits only from further out than its bubble opens.
  const fit = atLeast > 0 ? map.cameraForBounds(spread, options) : undefined;
  if (fit?.center && (fit.zoom ?? 0) < atLeast) map.easeTo({ center: fit.center, zoom: atLeast });
  else map.fitBounds(spread, options);
}
