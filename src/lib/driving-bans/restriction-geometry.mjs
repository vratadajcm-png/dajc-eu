/**
 * Geometry contract for Driving Bans and the future interactive map.
 * Coordinates, kilometrage and polylines are recorded only when an official
 * source supplied them. Missing geometry stays null; it is never inferred
 * from a place name, a country centroid or a guessed road alignment.
 */
import { isTrackedJurisdiction, corridorOnlyJurisdictions, isTrackedCorridorRoadClass } from '../../../config/europe-coverage.mjs';

export const GEOMETRY_ACCURACY = Object.freeze(['EXACT', 'ROAD_SECTION', 'APPROXIMATE', 'UNKNOWN']);
export const GEOMETRY_KINDS = Object.freeze(['POINT', 'LINE', 'POLYGON', 'NONE']);

const finite = value => typeof value === 'number' && Number.isFinite(value);
const httpsUrl = value => {
  try { const url = new URL(value); return url.protocol === 'https:' && !!url.hostname; } catch { return false; }
};

export function emptyGeometry() {
  return {
    kind: 'NONE',
    coordinates: null,
    road_number: null,
    direction: null,
    kilometrage_from: null,
    kilometrage_to: null,
    geometry_source: null,
    accuracy: 'UNKNOWN',
    invented: false,
  };
}

/** Reject any geometry that was not taken from a cited official source. */
export function validateRestrictionGeometry(geometry, { jurisdiction } = {}) {
  if (geometry == null) return emptyGeometry();
  if (typeof geometry !== 'object' || Array.isArray(geometry)) throw new Error('Geometry must be an object or null');
  if (geometry.invented === true) throw new Error('Invented geometry is forbidden');
  const kind = geometry.kind ?? (geometry.coordinates ? 'POINT' : 'NONE');
  if (!GEOMETRY_KINDS.includes(kind)) throw new Error(`Invalid geometry kind ${kind}`);
  const accuracy = geometry.accuracy ?? 'UNKNOWN';
  if (!GEOMETRY_ACCURACY.includes(accuracy)) throw new Error(`Invalid geometry accuracy ${accuracy}`);
  if (jurisdiction && !isTrackedJurisdiction(jurisdiction)) throw new Error(`Untracked jurisdiction ${jurisdiction}`);
  if (corridorOnlyJurisdictions.includes(jurisdiction) && geometry.road_class && !isTrackedCorridorRoadClass(geometry.road_class)) {
    throw new Error(`Corridor jurisdiction ${jurisdiction} may record only motorway or main_road geometry`);
  }
  const hasCoords = geometry.coordinates != null;
  if (kind === 'NONE' && hasCoords) throw new Error('NONE geometry cannot carry coordinates');
  if (hasCoords) {
    if (!httpsUrl(geometry.geometry_source)) throw new Error('Coordinates require an https geometry_source');
    if (accuracy === 'UNKNOWN') throw new Error('Coordinates require a stated accuracy');
    assertCoordinates(kind, geometry.coordinates);
  } else if (kind !== 'NONE') {
    throw new Error('A located geometry kind requires coordinates from the cited source');
  }
  for (const key of ['kilometrage_from', 'kilometrage_to']) {
    if (geometry[key] != null && !(finite(geometry[key]) && geometry[key] >= 0)) throw new Error(`Invalid ${key}`);
  }
  if (geometry.kilometrage_from != null && geometry.kilometrage_to != null && geometry.kilometrage_from > geometry.kilometrage_to) {
    throw new Error('kilometrage_from after kilometrage_to');
  }
  return {
    kind: hasCoords ? kind : 'NONE',
    coordinates: hasCoords ? geometry.coordinates : null,
    road_number: textOrNull(geometry.road_number),
    direction: textOrNull(geometry.direction),
    kilometrage_from: geometry.kilometrage_from ?? null,
    kilometrage_to: geometry.kilometrage_to ?? null,
    geometry_source: hasCoords ? geometry.geometry_source : (httpsUrl(geometry.geometry_source) ? geometry.geometry_source : null),
    accuracy: hasCoords ? accuracy : 'UNKNOWN',
    invented: false,
    ...(geometry.road_class ? { road_class: geometry.road_class } : {}),
  };
}

function textOrNull(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !value.trim()) throw new Error('Invalid geometry text field');
  return value.trim();
}

function assertCoordinates(kind, coordinates) {
  if (kind === 'POINT') {
    assertPoint(coordinates);
    return;
  }
  if (!Array.isArray(coordinates) || coordinates.length < (kind === 'POLYGON' ? 3 : 2)) throw new Error(`Invalid ${kind} coordinates`);
  for (const point of coordinates) assertPoint(point);
}

function assertPoint(point) {
  const lat = Array.isArray(point) ? point[1] ?? point[0] : point?.lat ?? point?.latitude;
  const lon = Array.isArray(point) ? (point.length > 1 && point[1] !== undefined && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90 ? point[0] : point[1]) : point?.lon ?? point?.longitude;
  // Accept [lon, lat] (GeoJSON) or {lat, lon}. Never accept a swapped pair that falls outside WGS84.
  const pair = Array.isArray(point)
    ? (Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90 ? { lon: point[0], lat: point[1] } : null)
    : (finite(lat) && finite(lon) ? { lat, lon } : null);
  if (!pair || !finite(pair.lat) || !finite(pair.lon) || pair.lat < -90 || pair.lat > 90 || pair.lon < -180 || pair.lon > 180) {
    throw new Error('Coordinates must be finite WGS84 values from the cited source');
  }
}

/**
 * Pull coordinates only from structured official payloads (DATEX II, GeoJSON, JSON).
 * HTML place names are ignored: they are not a geometry source.
 */
export function extractSourcedGeometry(payload, { sourceUrl, jurisdiction } = {}) {
  if (!httpsUrl(sourceUrl) || payload == null) return emptyGeometry();
  const text = typeof payload === 'string' ? payload : Buffer.isBuffer(payload) ? payload.toString('utf8') : JSON.stringify(payload);
  const points = [];
  const datex = [...text.matchAll(/<(?:[\w]+:)?(?:latitude|lat)>\s*(-?\d+(?:\.\d+)?)\s*<\/(?:[\w]+:)?(?:latitude|lat)>[\s\S]{0,200}?<(?:[\w]+:)?(?:longitude|lon)>\s*(-?\d+(?:\.\d+)?)\s*<\/(?:[\w]+:)?(?:longitude|lon)>/gi)];
  for (const match of datex) points.push([Number(match[2]), Number(match[1])]);
  if (!points.length) {
    const jsonPoints = [...text.matchAll(/"coordinates"\s*:\s*\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/g)];
    for (const match of jsonPoints) points.push([Number(match[1]), Number(match[2])]);
  }
  const road = /<(?:[\w]+:)?road(?:Number|Name)>\s*([^<]{1,40})\s*</i.exec(text)?.[1]
    ?? /"road(?:Number|_number|)"\s*:\s*"([^"]{1,40})"/i.exec(text)?.[1]
    ?? null;
  const direction = /<(?:[\w]+:)?direction(?:Relative|Named)?>\s*([^<]{1,80})\s*</i.exec(text)?.[1] ?? null;
  const km = /<(?:[\w]+:)?(?:kilometer|kilometre|distanceAlong)>\s*(\d+(?:\.\d+)?)\s*</i.exec(text);
  if (!points.length) {
    return validateRestrictionGeometry({
      ...emptyGeometry(),
      road_number: road,
      direction,
      kilometrage_from: km ? Number(km[1]) : null,
      geometry_source: road || km ? sourceUrl : null,
    }, { jurisdiction });
  }
  const unique = [];
  for (const point of points) {
    if (!unique.some(existing => existing[0] === point[0] && existing[1] === point[1])) unique.push(point);
  }
  return validateRestrictionGeometry({
    kind: unique.length === 1 ? 'POINT' : 'LINE',
    coordinates: unique.length === 1 ? unique[0] : unique,
    road_number: road,
    direction,
    kilometrage_from: km ? Number(km[1]) : null,
    kilometrage_to: null,
    geometry_source: sourceUrl,
    accuracy: unique.length === 1 ? 'EXACT' : 'ROAD_SECTION',
  }, { jurisdiction });
}

/** Public map feature: legal text fields plus sourced geometry or an explicit null. */
export function mapFeatureFromRule(rule, geometry = null) {
  const geo = validateRestrictionGeometry(geometry ?? rule.geometry ?? null, { jurisdiction: rule.jurisdiction });
  return {
    id: rule.ban_id || rule.uid || rule.id,
    jurisdiction: rule.jurisdiction,
    roads: Array.isArray(rule.roads) ? rule.roads : [],
    regions: Array.isArray(rule.regions) ? rule.regions : [],
    direction: rule.direction || null,
    road_number: geo.road_number || (rule.roads?.[0] ?? null),
    kilometrage_from: geo.kilometrage_from,
    kilometrage_to: geo.kilometrage_to,
    geometry: geo.coordinates ? geo : { ...geo, coordinates: null, kind: 'NONE' },
    geometry_available: Boolean(geo.coordinates),
    source_url: rule.source_url || null,
    verification_state: rule.verification_state || 'UNVERIFIED',
  };
}
