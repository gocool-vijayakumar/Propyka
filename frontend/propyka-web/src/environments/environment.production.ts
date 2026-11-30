// Used by `ng build` (production is the default configuration).
// Set apiUrl to the public address of the deployed API before building.
// No trailing slash.
export const environment = {
  production: true,
  apiUrl: 'https://YOUR-API-HOST.example.com',
  /** Map tiles. Swap for a tile provider's URL before production traffic (see docs/MAPS-PLAN.md). */
  map: {
    tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    maxZoom: 19
  }
};
