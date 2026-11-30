import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { ListingsService, PropertyDetail } from '../../../core/services/listings/listings.service';
import { LatLng, MapView } from '../../../shared/map-view/map-view';
import { ListingDetail } from './listing-detail';

// jsdom does not implement matchMedia, which the theme service reads.
beforeAll(() => {
  window.matchMedia ??= (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    }) as unknown as MediaQueryList;
});

/** Stands in for the Leaflet map, which jsdom cannot draw. Records what it was given. */
@Component({ selector: 'app-map-view', template: '<div class="map-stub"></div>' })
class MapViewStub {
  readonly pin = input<LatLng | null>(null);
  readonly area = input<number | null>(null);
  readonly height = input('');
  readonly label = input('');
}

function listing(overrides: Partial<PropertyDetail> = {}): PropertyDetail {
  return {
    id: 'p-1', slug: 'flat-in-anna-nagar', title: 'Flat in Anna Nagar', description: 'Bright flat',
    listingType: 'Sale', kind: 'Apartment', status: 'Published', price: 5_000_000, currency: 'INR',
    rentPeriod: null, bedrooms: 2, bathrooms: 2, areaSqFt: 900, plotAreaSqFt: null, yearBuilt: null,
    furnishing: null, viewCount: 3, showExactLocation: false,
    // What the API sends to the public for an approximate listing: no street lines, rounded point.
    address: {
      line1: '', line2: null, locality: 'Anna Nagar', city: 'Chennai', state: 'Tamil Nadu',
      postalCode: '600040', country: 'India', latitude: 13.09, longitude: 80.205
    },
    images: [], amenities: [], owner: { id: 'someone-else', fullName: 'Owner' },
    createdAt: '2026-11-13T00:00:00Z', publishedAt: '2026-11-13T00:00:00Z',
    ...overrides
  } as PropertyDetail;
}

async function render(property: PropertyDetail) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([{ path: 'listings/:slug', component: ListingDetail }]),
      { provide: ListingsService, useValue: { getPropertyBySlug: () => of(property), getFavouriteIds: () => of([]) } }
    ]
  });
  TestBed.overrideComponent(ListingDetail, { remove: { imports: [MapView] }, add: { imports: [MapViewStub] } });

  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/listings/flat-in-anna-nagar', ListingDetail);
  harness.detectChanges();

  const element = harness.routeNativeElement as HTMLElement;
  const map = harness.fixture.debugElement.query(d => d.componentInstance instanceof MapViewStub)
    ?.componentInstance as MapViewStub | undefined;

  return { element, map };
}

describe('ListingDetail location', () => {
  it('shows an area, not a pin, and explains the hidden street address', async () => {
    const { element, map } = await render(listing());

    expect(map?.area()).toBe(300);
    expect(map?.pin()).toEqual({ lat: 13.09, lng: 80.205 });
    expect(element.querySelector('.location-note')?.textContent).toContain('street address when you get in touch');

    const directions = element.querySelector<HTMLAnchorElement>('.location-links a');
    expect(directions?.textContent).toContain('Directions to the area');
    expect(directions?.href).toContain('route=%3B13.09%2C80.205');
  });

  it('shows the exact pin and full address when the owner allows it', async () => {
    const exact = listing({
      showExactLocation: true,
      address: { ...listing().address, line1: '12 Lake View Road', latitude: 13.089915, longitude: 80.204755 }
    });

    const { element, map } = await render(exact);

    expect(map?.area()).toBeNull();
    expect(element.querySelector('.address')?.textContent).toContain('12 Lake View Road');
    expect(element.querySelector('.location-note')).toBeNull();
    expect(element.querySelector('.location-links a')?.textContent).toContain('Get directions');
  });

  it('leaves the map out when the owner has not placed a pin', async () => {
    const noPin = listing({ address: { ...listing().address, latitude: null, longitude: null } });

    const { element, map } = await render(noPin);

    expect(map).toBeUndefined();
    expect(element.querySelector('.location-links')).toBeNull();
  });
});
