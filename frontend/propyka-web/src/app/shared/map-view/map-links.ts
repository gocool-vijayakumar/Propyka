import { LatLng } from './map-view';

/**
 * Links to openstreetmap.org for a listing's location. Opening OSM in a new tab
 * costs us nothing and needs no key.
 */
export interface MapLinks {
  /** The area on openstreetmap.org, with a marker only when the location is exact. */
  view: string;
  /** OSM directions with the destination filled in and the start left for the visitor. */
  directions: string;
}

export function osmLinks(point: LatLng, exact: boolean): MapLinks {
  const lat = point.lat.toString();
  const lng = point.lng.toString();
  const zoom = exact ? 17 : 15;
  const fragment = `#map=${zoom}/${lat}/${lng}`;

  // A marker on an approximate point would look exact, so leave it off.
  const view = exact
    ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}${fragment}`
    : `https://www.openstreetmap.org/${fragment}`;

  // route=<start>;<destination>, each "lat,lng". An empty start makes OSM ask for one.
  const directions =
    `https://www.openstreetmap.org/directions?route=${encodeURIComponent(`;${lat},${lng}`)}${fragment}`;

  return { view, directions };
}
