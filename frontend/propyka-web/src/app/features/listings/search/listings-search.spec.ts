import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import {
  ListingsService, PagedResult, PropertySearchQuery, PropertySummary
} from '../../../core/services/listings/listings.service';
import { MapArea, MapMarker, MapView } from '../../../shared/map-view/map-view';
import { ListingsSearch } from './listings-search';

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

/** Stands in for the Leaflet map, which jsdom cannot draw. */
@Component({ selector: 'app-map-view', template: '' })
class MapViewStub {
  readonly markers = input<readonly MapMarker[]>([]);
  readonly selectedId = input<string | null>(null);
  readonly fitMarkers = input(true);
  readonly height = input('');
  readonly label = input('');
  readonly markerSelect = output<string>();
  readonly areaChange = output<MapArea>();
}

function summary(id: string, overrides: Partial<PropertySummary> = {}): PropertySummary {
  return {
    id, slug: `listing-${id}`, title: `Listing ${id}`, listingType: 'Sale', kind: 'Apartment',
    status: 'Published', price: 85_00_000, currency: 'INR', rentPeriod: null, bedrooms: 2,
    bathrooms: 2, areaSqFt: 900, city: 'Chennai', locality: 'Anna Nagar', primaryImageUrl: null,
    publishedAt: '2026-11-13T00:00:00Z', latitude: 13.09, longitude: 80.205, isExactLocation: false,
    ...overrides
  };
}

const area: MapArea = { minLat: 13.0, maxLat: 13.2, minLng: 80.1, maxLng: 80.3 };

describe('ListingsSearch map view', () => {
  let queries: PropertySearchQuery[];

  async function render(url = '/listings') {
    queries = [];
    const items = [
      summary('a'),
      summary('b', { price: 25_000, listingType: 'Rent', rentPeriod: 'Monthly', isExactLocation: true, latitude: 13.1, longitude: 80.25 }),
      summary('c', { latitude: null, longitude: null })
    ];
    const result: PagedResult<PropertySummary> = { page: 1, pageSize: 50, total: 3, totalPages: 1, items };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'listings', component: ListingsSearch }]),
        {
          provide: ListingsService,
          useValue: {
            searchProperties: (q: PropertySearchQuery) => { queries.push(q); return of(result); },
            getFavouriteIds: () => of([])
          }
        }
      ]
    });
    TestBed.overrideComponent(ListingsSearch, { remove: { imports: [MapView] }, add: { imports: [MapViewStub] } });

    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl(url, ListingsSearch);
    harness.detectChanges();

    const map = () => harness.fixture.debugElement.query(d => d.componentInstance instanceof MapViewStub)
      ?.componentInstance as MapViewStub | undefined;

    return { harness, component, map };
  }

  it('starts as a list with no map', async () => {
    const { map } = await render();

    expect(map()).toBeUndefined();
    expect(queries[0].pageSize).toBe(12);
  });

  it('switches to the map with more results per page and a price marker for each pinned listing', async () => {
    const { harness, component, map } = await render();

    component.setView('map');
    harness.detectChanges();

    expect(queries.at(-1)?.pageSize).toBe(50);
    expect(map()?.markers()).toEqual([
      { id: 'a', lat: 13.09, lng: 80.205, label: '₹85L', approximate: true },
      { id: 'b', lat: 13.1, lng: 80.25, label: '₹25k/mo', approximate: false }
    ]);
    expect(harness.routeNativeElement?.textContent).toContain('1 on this page has no map location');
  });

  it('opens straight in map view from a shared link', async () => {
    const { map } = await render('/listings?view=map');

    expect(map()).toBeDefined();
    expect(queries[0].pageSize).toBe(50);
  });

  it('searches the area only after the user asks, then keeps the map where they left it', async () => {
    const { harness, component, map } = await render('/listings?view=map');
    const before = queries.length;

    map()!.areaChange.emit(area);
    harness.detectChanges();

    expect(queries.length).toBe(before);
    const button = harness.routeNativeElement!.querySelector<HTMLButtonElement>('.map-panel__search-area');
    expect(button?.textContent).toContain('Search this area');

    button!.click();
    harness.detectChanges();

    expect(queries.at(-1)).toEqual(expect.objectContaining(area));
    expect(map()?.fitMarkers()).toBe(false);
    expect(component.pendingArea()).toBeNull();
  });

  it('drops the area when the chip is cleared', async () => {
    const { harness, component } = await render('/listings?view=map');
    component.onAreaChange(area);
    component.searchThisArea();
    harness.detectChanges();

    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.area-chip')!.click();
    harness.detectChanges();

    expect(queries.at(-1)?.minLat).toBeUndefined();
    expect(component.area()).toBeNull();
  });
});
