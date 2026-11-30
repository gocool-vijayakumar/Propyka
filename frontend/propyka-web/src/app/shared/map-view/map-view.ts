import {
  Component, DestroyRef, ElementRef, ViewEncapsulation,
  afterNextRender, effect, inject, input, output, signal, viewChild
} from '@angular/core';
import type * as Leaflet from 'leaflet';
import { environment } from '../../../environments/environment';

export interface LatLng {
  lat: number;
  lng: number;
}

/** A labelled point, for example a listing's price on the search map. */
export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  /** Drawn dashed: the point is the centre of an area, not the property itself. */
  approximate: boolean;
}

/** The visible part of the map. */
export interface MapArea {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/** Roughly the middle of India, for a map with no pin yet. */
export const INDIA_CENTRE: LatLng = { lat: 22.5, lng: 79 };

/**
 * The only place that talks to Leaflet. Pages pass a pin in and get pin moves out,
 * so they can be tested without a real map (jsdom cannot draw one).
 *
 * Leaflet is loaded on first render, so pages without a map never download it.
 */
@Component({
  selector: 'app-map-view',
  template: `
    <div #host class="pk-map" [style.height]="height()" role="application"
         [attr.aria-label]="label()"></div>
    @if (loadFailed()) {
      <p class="pk-map__error">The map could not load. Check your connection and try again.</p>
    }
  `,
  styleUrl: './map-view.css',
  // Leaflet creates its own DOM, which Angular's style scoping cannot reach.
  // Every selector in map-view.css is prefixed with .pk-map to keep it contained.
  encapsulation: ViewEncapsulation.None
})
export class MapView {

  /** Where the map looks when there is no pin. */
  readonly centre = input<LatLng>(INDIA_CENTRE);
  readonly zoom = input(5);

  /** Zoom used when the pin is placed from outside, for example after an address search. */
  readonly pinZoom = input(16);

  readonly pin = input<LatLng | null>(null);

  /**
   * Radius in metres. When set, the map draws a shaded area around the pin instead
   * of the pin itself, for listings that only show an approximate location.
   */
  readonly area = input<number | null>(null);

  /** Lets the user drag the pin and click the map to place it. */
  readonly editable = input(false);

  readonly height = input('320px');
  readonly label = input('Map');

  readonly pinChange = output<LatLng>();

  /** Labelled markers, for example search results. */
  readonly markers = input<readonly MapMarker[]>([]);
  readonly selectedId = input<string | null>(null);

  /** Zoom to show every marker whenever a new set arrives. Turn off while the user browses an area they chose. */
  readonly fitMarkers = input(true);

  readonly markerSelect = output<string>();

  /** Fires after the user pans or zooms. Not after the map moves itself, for example to fit markers. */
  readonly areaChange = output<MapArea>();

  readonly loadFailed = signal(false);

  private host = viewChild.required<ElementRef<HTMLElement>>('host');
  private ready = signal(false);

  private L?: typeof Leaflet;
  private map?: Leaflet.Map;
  private marker?: Leaflet.Marker;
  private circle?: Leaflet.Circle;
  private markerLayer?: Leaflet.LayerGroup;
  private lastFitted?: readonly MapMarker[];
  private movingItself = false;

  constructor() {
    afterNextRender(() => void this.init());

    // Keep the Leaflet marker in step with the pin input.
    effect(() => {
      const pin = this.pin();
      const editable = this.editable();
      const area = this.area();

      if (this.ready()) {
        this.syncCircle(pin, area);
        this.syncMarker(area ? null : pin, editable);
      }
    });

    effect(() => {
      const markers = this.markers();
      const selectedId = this.selectedId();
      const fit = this.fitMarkers();

      if (this.ready()) {
        this.syncMarkers(markers, selectedId, fit);
      }
    });

    inject(DestroyRef).onDestroy(() => this.map?.remove());
  }

  private async init(): Promise<void> {
    try {
      const module = await import('leaflet');
      // Leaflet 1.x is a UMD bundle; depending on the bundler it arrives as the default export.
      this.L = ((module as unknown as { default?: typeof Leaflet }).default ?? module) as typeof Leaflet;
    } catch {
      this.loadFailed.set(true);
      return;
    }

    const L = this.L;
    const start = this.pin() ?? this.centre();

    this.map = L.map(this.host().nativeElement, {
      center: [start.lat, start.lng],
      zoom: this.pin() ? (this.area() ? 15 : this.pinZoom()) : this.zoom(),
      // Off until the map is used, so scrolling the page past it does not zoom it.
      scrollWheelZoom: false
    });

    L.tileLayer(environment.map.tileUrl, {
      attribution: environment.map.attribution,
      maxZoom: environment.map.maxZoom
    }).addTo(this.map);

    this.map.on('focus click', () => this.map?.scrollWheelZoom.enable());
    this.map.on('blur', () => this.map?.scrollWheelZoom.disable());

    this.map.on('moveend', () => {
      if (this.movingItself || !this.map) return;

      const bounds = this.map.getBounds();
      this.areaChange.emit({
        minLat: round6(bounds.getSouth()), maxLat: round6(bounds.getNorth()),
        minLng: round6(bounds.getWest()), maxLng: round6(bounds.getEast())
      });
    });

    this.map.on('click', (event: Leaflet.LeafletMouseEvent) => {
      if (this.editable()) {
        this.emit(event.latlng);
      }
    });

    this.ready.set(true);
  }

  private syncCircle(pin: LatLng | null, radius: number | null): void {
    const map = this.map!;

    if (!pin || !radius) {
      this.circle?.remove();
      this.circle = undefined;
      return;
    }

    if (!this.circle) {
      this.circle = this.L!.circle([pin.lat, pin.lng], { radius, className: 'pk-map__area' }).addTo(map);
    } else {
      this.circle.setLatLng([pin.lat, pin.lng]);
      this.circle.setRadius(radius);
    }

    const circle = this.circle;
    this.moveItself(() => map.fitBounds(circle.getBounds(), { padding: [24, 24], maxZoom: this.pinZoom(), animate: false }));
  }

  private syncMarker(pin: LatLng | null, editable: boolean): void {
    const L = this.L!;
    const map = this.map!;

    if (!pin) {
      this.marker?.remove();
      this.marker = undefined;
      return;
    }

    if (!this.marker) {
      this.marker = L.marker([pin.lat, pin.lng], {
        icon: L.divIcon({ className: 'pk-map__pin', html: '<span></span>', iconSize: [28, 28], iconAnchor: [14, 28] }),
        draggable: editable,
        keyboard: true,
        title: 'Property location'
      }).addTo(map);

      this.marker.on('dragend', () => this.emit(this.marker!.getLatLng()));
      this.moveItself(() => map.setView([pin.lat, pin.lng], Math.max(map.getZoom(), this.pinZoom()), { animate: false }));
      return;
    }

    const current = this.marker.getLatLng();

    // A pin that moved by drag or click is already where the user put it. A pin that
    // moved from outside (an address search) needs the map to follow it.
    if (!this.same(current, pin)) {
      this.marker.setLatLng([pin.lat, pin.lng]);
      this.moveItself(() => map.setView([pin.lat, pin.lng], Math.max(map.getZoom(), this.pinZoom()), { animate: false }));
    }

    if (editable) {
      this.marker.dragging?.enable();
    } else {
      this.marker.dragging?.disable();
    }
  }

  private syncMarkers(markers: readonly MapMarker[], selectedId: string | null, fit: boolean): void {
    const L = this.L!;
    const map = this.map!;

    this.markerLayer ??= L.layerGroup().addTo(map);
    this.markerLayer.clearLayers();

    for (const m of markers) {
      const selected = m.id === selectedId;
      const classes = 'pk-map__price' + (selected ? ' pk-map__price--on' : '') + (m.approximate ? ' pk-map__price--approx' : '');

      L.marker([m.lat, m.lng], {
        // A zero-size icon; the label is centred over the point by CSS.
        icon: L.divIcon({ className: 'pk-map__price-anchor', html: `<span class="${classes}">${escapeHtml(m.label)}</span>`, iconSize: [0, 0] }),
        keyboard: true,
        title: m.approximate ? `${m.label} (approximate area)` : m.label,
        riseOnHover: true,
        zIndexOffset: selected ? 1000 : 0
      })
        .on('click', () => this.markerSelect.emit(m.id))
        .addTo(this.markerLayer);
    }

    // Fit only when a new set of markers arrives, not when the selection changes.
    if (fit && markers.length > 0 && markers !== this.lastFitted) {
      this.moveItself(() => markers.length === 1
        ? map.setView([markers[0].lat, markers[0].lng], 14, { animate: false })
        : map.fitBounds(L.latLngBounds(markers.map(m => [m.lat, m.lng] as [number, number])),
            { padding: [40, 40], maxZoom: 15, animate: false }));
    }

    this.lastFitted = markers;
  }

  /** Moves made by code, not the user, so they do not count as the user choosing an area. */
  private moveItself(move: () => void): void {
    this.movingItself = true;
    try {
      // Without animation Leaflet fires moveend synchronously, inside this window.
      move();
    } finally {
      this.movingItself = false;
    }
  }

  private emit(point: Leaflet.LatLng): void {
    // Six decimal places is about 10 cm: more precision than a pin can mean.
    const pin = { lat: round6(point.lat), lng: round6(point.lng) };

    this.marker?.setLatLng([pin.lat, pin.lng]);
    this.pinChange.emit(pin);
  }

  private same(a: Leaflet.LatLng, b: LatLng): boolean {
    return round6(a.lat) === round6(b.lat) && round6(a.lng) === round6(b.lng);
  }
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}
