export const environment = {
  production: false,
  apiUrl: 'https://localhost:7063',
  /** Map tiles. Swap for a tile provider's URL before production traffic (see docs/MAPS-PLAN.md). */
  map: {
    tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
    maxZoom: 19
  }
};
