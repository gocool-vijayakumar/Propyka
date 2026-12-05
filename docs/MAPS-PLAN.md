# OpenStreetMap integration plan

**Status:** phases 1 to 3 built (13 November 2026). Phase 4 planned.

## Goal

Owners pin their property on a map when they create a listing. Visitors see where a
listing is on its detail page, and can browse search results on a map. Everything uses
OpenStreetMap data, with no Google Maps key and no per-request cost while traffic is small.

## What already exists

- `PropertyAddress` has nullable `Latitude` and `Longitude` columns, validated to
  -90..90 and -180..180 in `AddressRequest`.
- The listing form already sends `latitude` and `longitude` when it has them, but no
  screen lets the owner set them, so every row is null today.
- Search results (`PropertySummaryResponse`) do not return coordinates.

## The rules we must follow

OpenStreetMap's servers are free but run by volunteers, and they come with usage
policies. Breaking them gets the app blocked.

**Map tiles** ([tile usage policy](https://operations.osmfoundation.org/policies/tiles/)):

- Show "© OpenStreetMap contributors" on every map, visible and linked.
- Send an honest Referer (browsers do this by default; do not set `Referrer-Policy: no-referrer`).
- No offline mode, no pre-downloading areas, no fetching tiles outside the visible map.
- No service guarantee, and heavy users can be cut off. Fine for development and a small
  launch. Switch to a tile provider before real traffic (see "Tile source" below).

**Geocoding with Nominatim** ([Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/)):

- At most **1 request per second for the whole app**, not per user.
- **No autocomplete** (no search-as-you-type).
- Identify the app with its own User-Agent, and cache results.
- No bulk geocoding of existing listings.

These rules decide the design: geocoding only happens when an owner presses a button, it
goes through our API (which queues and caches), and the owner's pin is what we store.

## Design

### Library: Leaflet

- [Leaflet](https://leafletjs.com/) 1.9: small (about 40 KB gzipped), stable, works with
  raster OSM tiles out of the box, and is the library the OSM wiki points to first.
- Use it directly through one wrapper component, `shared/map-view`, not a third-party
  Angular wrapper. Wrappers lag behind Angular releases, and the project is on Angular 22.
- Load it lazily, so pages without a map do not download it.
- MapLibre GL (vector tiles, smoother zoom) is the upgrade path if the map becomes a
  headline feature. Not needed for the first version.

### Tile source, set by configuration

Add to each environment file:

```ts
map: {
  tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19
}
```

Development uses the OSM tile server. Production switches to an OSM-based provider with
a free tier (for example MapTiler, Stadia Maps or Thunderforest), or to self-hosted
Protomaps files, by changing these values only. Dark mode uses the provider's dark style
when there is one, otherwise a CSS filter on the tile layer.

### Geocoding through our API

New endpoint: `GET /api/geocode?q=...` (signed-in users only).

1. Normalise the query (trim, lower-case, collapse spaces) and look it up in a new
   `GeocodeCache` table. Return the cached result if present (keep for 30 days).
2. Otherwise wait for a single app-wide slot (a `SemaphoreSlim` plus a 1-second gap,
   in a singleton service), then call Nominatim with
   `User-Agent: Propyka/1.0 (+contact page URL)`, `countrycodes=in`, `limit=5`.
3. Save and return up to five candidates: display name, latitude, longitude.
4. Rate limit the endpoint per user as well (for example 10 a minute) so one person
   cannot use up the app-wide budget.

Running more than one API instance would need a shared queue. Not a concern yet.

### Privacy: approximate location by default

Many owners do not want their exact door on a public map.

- New column `Property.ShowExactLocation` (default `false`).
- When it is false, the API rounds coordinates to 3 decimal places (about 110 m)
  **on the server** before returning them, and the detail map draws a circle of about
  300 m instead of a pin. The exact point never leaves the server.
- The owner's own edit screen always gets the exact point.

## Phases

Each phase can ship on its own.

### Phase 1: pin the location when creating a listing (done)

Built as described below, with two additions:

- The form tries up to four searches, from the full address down to just the city,
  because Nominatim rarely knows house numbers. It says when only the area matched.
  Address line 2 (flat, floor) is never sent.
- The owner's own endpoint (`/api/properties/mine/{id}`) always returns the exact pin.

Settings: `Geocoding:BaseUrl`, `Geocoding:UserAgent`, `Geocoding:CountryCodes` (default `in`)
in `appsettings.json`; tiles in `environment*.ts` under `map`.


- `MapView` wrapper component: centre, zoom, one optional marker, `draggable` flag,
  emits the marker position. Scroll-wheel zoom off until the map is clicked, so the map
  does not trap page scrolling on phones.
- Listing form, Location step: a "Find on map" button geocodes the typed address and
  drops a pin. The owner drags the pin to the exact spot, or taps the map to place it.
  Without a match, the map centres on the city and the owner places the pin by hand.
- Backend: `GeocodeController`, `NominatimGeocoder`, `GeocodeCache` entity and migration.
- Coordinates stay optional for publishing in this phase.

### Phase 2: map on the listing detail page (done)

- `Property.ShowExactLocation`, default **off** (migration `AddShowExactLocation`; existing
  listings start off too). The owner turns it on with a checkbox on the Location step.
- Off: the public detail response rounds coordinates to 3 decimal places (about 110 m)
  **and leaves out address lines 1 and 2**, on the server. A rounded pin next to the full
  street address would protect nothing. Locality, city, state and postcode stay visible.
- The detail page's Location section shows a map: a shaded 300 m area when off, a pin when
  on. Below it: "Get directions" / "Directions to the area" and "View larger map", built
  by `shared/map-view/map-links.ts`. Directions use
  `https://www.openstreetmap.org/directions?route=;lat,lng` (URL-encoded), which leaves the
  start empty for the visitor. No marker is put on the larger map for an approximate point.
- The owner sees a note that the page shows what buyers see, and how to change it.
- Listings without a pin show the address only, with no map.

### Phase 3: map view of search results (done)

- **Public point stored on the address.** `PropertyAddress.PublicLatitude` and
  `PublicLongitude` hold the exact point when the owner allows it, otherwise the point
  rounded to 3 decimal places. Kept in step on create and update; the
  `AddPublicCoordinates` migration fills them for existing pins. Search results, the
  map-area filter and the public detail page all use these columns.
  **Why stored:** filtering on the exact point would leak it. Shrinking a search box
  until an approximate listing drops out would reveal where it really is. With the
  stored public point, the most anyone learns is the ~110 m cell the public already sees.
- Search results (`PropertySummaryResponse`) carry `latitude`, `longitude` and
  `isExactLocation`; favourites and "my listings" too.
- `GET /api/properties?minLat=&maxLat=&minLng=&maxLng=`: all four or none, minimum not
  above maximum, otherwise 400. Composite index on `(PublicLatitude, PublicLongitude)`.
- Search page: a List / Map switch, kept in the address as `?view=map`. The map view
  shows the map beside the cards with up to 50 results a page, each pinned listing as a
  price marker (₹85L, ₹1.2Cr, ₹25k/mo; dashed when approximate). Clicking a marker
  highlights and scrolls to its card; hovering a card highlights its marker. Moving the
  map shows "Search this area"; the map's own fitting does not. Listings without a pin
  are counted in a note.
- Not done yet: marker clustering. Close markers overlap at city zoom until you zoom in;
  add `leaflet.markercluster` once a city has more than about 100 pins. Move to PostGIS
  only for radius search ("within 5 km") or polygons.

### Phase 4: later ideas

- Nearby schools, hospitals and transit from the Overpass API, fetched once per listing
  and cached (Overpass has its own usage limits).
- Make coordinates required for publishing once most listings have them.

## Testing

- jsdom cannot draw maps. Keep all Leaflet calls inside `MapView`, and replace it with a
  stub in component tests for the form, detail and search pages.
- Unit test the rounding rule and the geocode cache key on the API.
- Check the real map by hand in the browser: drag the pin, then light and dark themes,
  then a phone-width screen.

## Before production

- Switch the tile source to a provider, or confirm traffic is small enough for OSM tiles.
- Put a real contact URL in the Nominatim User-Agent.
- If a Content-Security-Policy is added, allow the tile host in `img-src`.
- Add OpenStreetMap (ODbL) to an "About / credits" page as well as on the maps.
