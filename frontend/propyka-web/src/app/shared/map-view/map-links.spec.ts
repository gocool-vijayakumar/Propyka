import { osmLinks } from './map-links';

describe('osmLinks', () => {
  const point = { lat: 13.09, lng: 80.205 };

  it('marks the exact spot when the owner shows the exact location', () => {
    const links = osmLinks(point, true);

    expect(links.view).toBe('https://www.openstreetmap.org/?mlat=13.09&mlon=80.205#map=17/13.09/80.205');
  });

  it('shows only the area, with no marker, for an approximate location', () => {
    const links = osmLinks(point, false);

    expect(links.view).toBe('https://www.openstreetmap.org/#map=15/13.09/80.205');
    expect(links.view).not.toContain('mlat');
  });

  it('builds directions to the point with the start left empty', () => {
    const links = osmLinks(point, false);

    expect(links.directions).toBe(
      'https://www.openstreetmap.org/directions?route=%3B13.09%2C80.205#map=15/13.09/80.205');
  });
});
