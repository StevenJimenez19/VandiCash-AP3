import {
  AfterViewInit, Component, ElementRef, EventEmitter, HostListener, Input, OnChanges,
  OnDestroy, Output, ViewChild, computed, effect, inject, signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular/lazy';
import { App } from '@capacitor/app';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import * as L from 'leaflet';
import {
  COLLECTION_RADII, CollectionRadius, CollectionStop, Coordinates, classifyProximity, distanceMeters,
} from '../core/collection-location';
import { RouteDeviceService } from './route-device.service';

type RouteFilter = 'all' | 'today' | 'upcoming' | 'overdue' | 'nearby' | 'paid';
type RoutePanel = 'points' | 'zone' | 'sensor' | 'data';
type Reference = { location: Coordinates; stopId?: string; label: string };

@Component({
  selector: 'app-collection-route',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  providers: [RouteDeviceService],
  templateUrl: './collection-route.component.html',
  styleUrl: './collection-route.component.scss',
})
export class CollectionRouteComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() stops: CollectionStop[] = [];
  @Input() online = false;
  @Input() today = '';
  @Input() locationsError = '';
  @Output() readonly details = new EventEmitter<string>();
  @ViewChild('mapSurface', { static: true }) private mapSurface!: ElementRef<HTMLElement>;

  readonly device = inject(RouteDeviceService);
  readonly radii = COLLECTION_RADII;
  readonly filter = signal<RouteFilter>('all');
  readonly panel = signal<RoutePanel>('points');
  readonly sort = signal(false);
  readonly radius = signal<CollectionRadius>(100);
  readonly reference = signal<Reference | undefined>(undefined);
  readonly manualMode = signal(false);
  readonly mapState = signal<'loading' | 'ready' | 'offline' | 'error'>('loading');
  readonly stopData = signal<CollectionStop[]>([]);
  readonly todayValue = signal('');
  private map?: L.Map;
  private tiles?: L.TileLayer;
  private stopsLayer?: L.LayerGroup;
  private zoneLayer?: L.LayerGroup;
  private positionLayer?: L.LayerGroup;
  private marker?: L.CircleMarker;
  private precision?: L.Circle;
  private centered = false;
  private appState?: PluginListenerHandle;
  private destroyed = false;
  private tileTimeout?: ReturnType<typeof setTimeout>;
  private readonly insideBefore = signal<boolean | undefined>(undefined);
  readonly transition = signal('');

  readonly selected = computed(() => this.stopData().find(stop => stop.id === this.reference()?.stopId));
  readonly distance = computed(() => {
    const position = this.device.position();
    const reference = this.reference();
    return position && reference ? distanceMeters(position.coords, reference.location) : undefined;
  });
  readonly proximity = computed(() => {
    const position = this.device.position();
    const distance = this.distance();
    return position && distance !== undefined
      ? classifyProximity(distance, position.coords.accuracy, this.radius())
      : undefined;
  });
  readonly visibleStops = computed(() => {
    const position = this.device.position();
    const filter = this.filter();
    const today = this.todayValue();
    const stops = this.stopData().map(stop => ({
      ...stop,
      distance: position ? distanceMeters(position.coords, stop) : undefined,
    })).filter(stop => {
      switch (filter) {
        case 'today': return stop.state === 'pending' && stop.installment?.due_date === today;
        case 'upcoming': return stop.state === 'pending' && (stop.installment?.due_date ?? '') > today;
        case 'overdue': return stop.state === 'overdue';
        case 'paid': return stop.state === 'paid';
        case 'nearby': return position && stop.distance !== undefined
          && classifyProximity(stop.distance, position.coords.accuracy, this.radius()) === 'inside';
        default: return true;
      }
    });
    return this.sort() && position ? stops.sort((a, b) => a.distance! - b.distance!) : stops;
  });

  constructor() {
    effect(() => {
      const position = this.device.position();
      if (position) this.drawPosition(position.coords, position.coords.accuracy);
    });
    effect(() => {
      const reference = this.reference();
      const radius = this.radius();
      this.zoneLayer?.clearLayers();
      if (reference && this.zoneLayer) {
        L.circle(this.latLng(reference.location), {radius, color: '#6545aa', weight: 2, fillOpacity: 0.12, interactive: false})
          .addTo(this.zoneLayer);
        if (!reference.stopId) {
          L.circleMarker(this.latLng(reference.location), {radius: 6, color: '#6545aa', fillOpacity: 1, interactive: false})
            .addTo(this.zoneLayer);
        }
      }
    });
    effect(() => {
      const proximity = this.proximity();
      if (proximity !== 'inside' && proximity !== 'outside') return;
      const inside = proximity === 'inside';
      const previous = this.insideBefore();
      if (previous === inside) return;
      if (previous !== undefined || inside) {
        this.transition.set(inside ? 'Has ingresado en la zona de cobro.' : 'Has salido de la zona de cobro.');
      }
      this.insideBefore.set(inside);
    });
  }

  ngOnChanges(): void {
    this.stopData.set(this.stops);
    this.todayValue.set(this.today);
    const reference = this.reference();
    if (reference?.stopId) {
      const fresh = this.stops.find(stop => stop.id === reference.stopId);
      if (!fresh) this.clearReference();
      else if (fresh.latitude !== reference.location.latitude || fresh.longitude !== reference.location.longitude) {
        this.clearTransition();
        this.reference.set({location: fresh, stopId: fresh.id, label: fresh.clientName});
      }
    }
    if (this.map) {
      this.drawStops();
      this.updateTiles();
    }
  }

  ngAfterViewInit(): void {
    void this.device.inspect();
    if (Capacitor.isNativePlatform()) {
      void App.addListener('appStateChange', ({isActive}) => {
        if (!isActive) this.pause();
        else void this.device.inspect();
      }).then(async handle => {
        if (this.destroyed) {
          await handle.remove();
          return;
        }
        this.appState = handle;
      }).catch(() => undefined);
    }
    queueMicrotask(() => { if (!this.destroyed) this.createMap(); });
  }

  private createMap(): void {
    try {
      const map = L.map(this.mapSurface.nativeElement, {scrollWheelZoom: false, zoomControl: false, minZoom: 2, maxZoom: 19});
      // This is the world view, before any device position or authorized point exists.
      map.setView([0, 0], 2);
      this.map = map;
      this.stopsLayer = L.layerGroup().addTo(map);
      this.zoneLayer = L.layerGroup().addTo(map);
      this.positionLayer = L.layerGroup().addTo(map);
      this.drawStops();
      this.updateTiles();
      if (this.stops.length) {
        map.fitBounds(L.latLngBounds(this.stops.map(stop => this.latLng(stop))), {padding: [30, 30], maxZoom: 15});
      }
      const position = this.device.position();
      if (position) this.drawPosition(position.coords, position.coords.accuracy);
      map.on('click', (event: L.LeafletMouseEvent) => {
        if (this.manualMode()) this.setManualReference(event.latlng);
      });
    } catch {
      this.map?.remove();
      this.map = undefined;
      this.tiles = undefined;
      this.marker = undefined;
      this.precision = undefined;
      this.mapState.set('error');
    }
  }

  @HostListener('document:visibilitychange')
  onVisibility(): void {
    if (document.hidden) this.pause();
    else void this.device.inspect();
  }

  pause(): void {
    void this.device.stopTracking();
    void this.device.stopSensor();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.tileTimeout);
    this.pause();
    void this.appState?.remove().catch(() => undefined);
    this.map?.remove();
  }

  select(stop: CollectionStop): void {
    this.manualMode.set(false);
    this.clearTransition();
    this.radius.set(stop.radius_m);
    this.reference.set({location: stop, stopId: stop.id, label: stop.clientName});
    this.map?.setView(this.latLng(stop), Math.max(this.map.getZoom(), 15));
  }

  clearReference(): void {
    this.reference.set(undefined);
    this.clearTransition();
  }

  setRadius(radius: CollectionRadius): void {
    this.radius.set(radius);
    this.clearTransition();
  }

  useMapCenter(): void {
    if (this.map) this.setManualReference(this.map.getCenter());
  }

  center(): void {
    const position = this.device.position();
    if (position && this.map) this.map.setView(this.latLng(position.coords), Math.max(this.map.getZoom(), 15));
  }

  zoom(direction: number): void { this.map?.setZoom(this.map.getZoom() + direction); }
  pan(x: number, y: number): void { this.map?.panBy([x, y]); }
  retryMap(): void {
    if (!this.map) {
      this.createMap();
      return;
    }
    if (this.tiles) { this.map.removeLayer(this.tiles); this.tiles = undefined; }
    this.updateTiles();
  }
  openDetails(stop: CollectionStop): void {
    if (stop.installment) this.details.emit(stop.installment.loan_id);
  }

  stopStatus(stop: CollectionStop): string {
    return {pending: 'Pendiente', overdue: 'Vencido', paid: 'Completado', none: 'Sin cuotas'}[stop.state];
  }

  chipState(kind: 'connection' | 'permission' | 'gps' | 'tracking' | 'sensor'): 'ok' | 'warn' | 'error' | 'idle' {
    if (kind === 'connection') return this.online ? 'ok' : 'error';
    if (kind === 'permission') {
      const permission = this.device.permission();
      if (permission === 'Denegado') return 'error';
      if (permission.includes('autorizad')) return 'ok';
      return 'warn';
    }
    if (kind === 'gps') {
      const gps = this.device.gps();
      if (gps === 'Ubicación disponible' || gps === 'Servicios de ubicación activados') return 'ok';
      if (gps.includes('desactivados') || gps.includes('no disponible')) return 'error';
      return 'warn';
    }
    if (kind === 'tracking') {
      const tracking = this.device.tracking();
      return tracking === 'active' ? 'ok' : tracking === 'starting' ? 'warn' : 'idle';
    }
    const sensor = this.device.sensor();
    if (sensor === 'active') return 'ok';
    if (sensor === 'waiting') return 'warn';
    if (sensor === 'denied' || sensor === 'unavailable') return 'error';
    return 'idle';
  }

  private setManualReference(latLng: L.LatLng): void {
    this.clearTransition();
    this.manualMode.set(false);
    this.reference.set({location: {latitude: latLng.lat, longitude: latLng.lng}, label: 'Referencia manual'});
  }

  private clearTransition(): void {
    this.insideBefore.set(undefined);
    this.transition.set('');
  }

  private updateTiles(): void {
    if (!this.map) return;
    if (!this.online) {
      clearTimeout(this.tileTimeout);
      if (this.tiles) this.map.removeLayer(this.tiles);
      this.tiles = undefined;
      this.mapState.set('offline');
      return;
    }
    if (this.tiles) return;
    this.mapState.set('loading');
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    });
    this.tiles = tiles;
    clearTimeout(this.tileTimeout);
    this.tileTimeout = setTimeout(() => {
      if (this.tiles === tiles && this.mapState() === 'loading') this.mapState.set('error');
    }, 12000);
    tiles.on('tileload', () => {
      if (this.tiles === tiles) { clearTimeout(this.tileTimeout); this.mapState.set('ready'); }
    });
    tiles.on('tileerror', () => {
      if (this.tiles === tiles) { clearTimeout(this.tileTimeout); this.mapState.set('error'); }
    });
    tiles.addTo(this.map);
  }

  private drawStops(): void {
    if (!this.stopsLayer) return;
    this.stopsLayer.clearLayers();
    const colors = {pending: '#ad6100', overdue: '#bc3740', paid: '#167250', none: '#53636e'};
    for (const stop of this.stops) {
      const marker = L.circleMarker(this.latLng(stop), {
        radius: 8, color: '#fff', weight: 2, fillColor: colors[stop.state], fillOpacity: 1,
      });
      const label = document.createElement('span');
      label.textContent = stop.clientName;
      marker.bindTooltip(label);
      marker.on('click', event => {
        L.DomEvent.stopPropagation(event);
        if (this.manualMode()) this.setManualReference(event.latlng);
        else this.select(stop);
      });
      this.stopsLayer.addLayer(marker);
    }
  }

  private drawPosition(position: Coordinates, accuracy: number): void {
    if (!this.map || !this.positionLayer) return;
    const center = this.latLng(position);
    if (!this.marker) {
      this.precision = L.circle(center, {radius: accuracy, color: '#2364b0', weight: 1, fillOpacity: 0.12, interactive: false});
      this.marker = L.circleMarker(center, {radius: 8, color: '#fff', weight: 2, fillColor: '#2364b0', fillOpacity: 1})
        .bindTooltip('Mi ubicación');
      this.positionLayer.addLayer(this.precision).addLayer(this.marker);
    }
    this.marker.setLatLng(center);
    this.precision?.setLatLng(center).setRadius(accuracy);
    if (!this.centered && !this.reference()) this.center();
    this.centered = true;
  }

  private latLng(position: Coordinates): L.LatLngTuple { return [position.latitude, position.longitude]; }
}
