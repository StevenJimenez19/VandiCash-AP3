import { NgFor, NgIf } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Geolocation } from '@capacitor/geolocation';
import { AuthService } from '../core/auth.service';
import { COLLECTION_RADII, CollectionLocation, CollectionRadius } from '../core/collection-location';
import { locationError, prepareLocation } from '../core/device-location';
import { LendingService } from '../core/lending.service';
import { Profile, Relationship } from '../core/models';

@Component({
  selector: 'app-collection-location-editor',
  standalone: true,
  imports: [FormsModule, NgFor, NgIf],
  templateUrl: './collection-location-editor.component.html',
  styles: [`
    label:not(.consent) { display: grid; margin: .65rem 0; gap: .25rem; }
    input:not([type=checkbox]), select { width: 100%; padding: .45rem; border-radius: .4rem; }
    button { margin: .35rem .45rem .35rem 0; padding: .6rem; }
  `],
})
export class CollectionLocationEditorComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly lending = inject(LendingService);
  readonly radii = COLLECTION_RADII;
  readonly points = signal<CollectionLocation[]>([]);
  readonly lenders = signal<Profile[]>([]);
  readonly busy = signal(false);
  readonly message = signal('');
  lenderId = '';
  latitude: number | null = null;
  longitude: number | null = null;
  address = '';
  radius: CollectionRadius = 100;
  consent = false;

  ngOnInit(): void { void this.load(); }

  lenderName(id: string): string { return this.lenders().find(lender => lender.id === id)?.full_name || 'Prestamista asociado'; }

  chooseLender(id: string): void {
    this.lenderId = id;
    this.consent = false;
    const point = this.points().find(item => item.lender_id === id);
    this.latitude = point?.latitude ?? null;
    this.longitude = point?.longitude ?? null;
    this.address = point?.address ?? '';
    this.radius = point?.radius_m ?? 100;
  }

  load(): Promise<void> {
    return this.run(async () => { await this.reload(); });
  }

  locate(): Promise<void> {
    return this.run(async () => {
      try {
        const {options} = await prepareLocation();
        const {coords} = await Geolocation.getCurrentPosition(options);
        this.latitude = Number(coords.latitude.toFixed(6));
        this.longitude = Number(coords.longitude.toFixed(6));
        this.consent = false;
        this.message.set(`Revisa el punto antes de compartirlo. Precisión ±${Math.round(coords.accuracy)} m.`);
      } catch (error) {
        this.message.set(locationError(error));
      }
    });
  }

  save(): Promise<void> {
    return this.run(async () => {
      const clientId = this.auth.profile$.value?.id;
      const lenderId = this.lenderId;
      const latitude = this.latitude;
      const longitude = this.longitude;
      if (!clientId || !this.consent || !this.lenders().some(lender => lender.id === lenderId)) {
        throw new Error('Elige un prestamista y confirma que quieres compartir el punto.');
      }
      if (latitude === null || longitude === null || !Number.isFinite(latitude) || !Number.isFinite(longitude)
        || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || !this.address.trim()) {
        throw new Error('Completa la dirección y revisa las coordenadas.');
      }
      const point = {latitude, longitude, address: this.address.trim(), radius_m: this.radius};
      const table = this.auth.backend.client.from('collection_locations');
      const existing = this.points().find(item => item.lender_id === lenderId);
      const {data, error} = await (existing
        ? table.update(point).eq('id', existing.id).eq('client_id', clientId).select('id').single()
        : table.insert({...point, client_id: clientId, lender_id: lenderId}).select('id').single());
      if (error || !data) throw error ?? new Error('Supabase no confirmó el punto.');
      this.consent = false;
      await this.reload();
      this.message.set('El punto se compartió con el prestamista seleccionado.');
    });
  }

  revoke(point: CollectionLocation): Promise<void> {
    return this.run(async () => {
      const {data, error} = await this.auth.backend.client.from('collection_locations')
        .delete().eq('id', point.id).eq('client_id', point.client_id).select('id').single();
      if (error || !data) throw error ?? new Error('Supabase no confirmó el retiro.');
      this.points.update(points => points.filter(item => item.id !== point.id));
      if (this.lenderId === point.lender_id) this.chooseLender('');
      this.message.set('Autorización retirada. El cambio se reflejará en la próxima sincronización del prestamista.');
    });
  }

  private async reload(): Promise<void> {
    const [relationships, profiles, points] = await Promise.all([
      this.lending.rows<Relationship>('lender_clients'),
      this.lending.rows<Profile>('profiles'),
      this.lending.rows<CollectionLocation>('collection_locations'),
    ]);
    const client = this.auth.profile$.value?.id;
    const activeLenders = new Set(relationships.filter(row => row.active && row.client_id === client).map(row => row.lender_id));
    this.lenders.set(profiles.filter(profile => profile.active && activeLenders.has(profile.id)));
    this.points.set(points.filter(point => point.client_id === client));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    try { await action(); }
    catch (error) {
      const code = (error as {code?: string})?.code;
      this.message.set(code === 'PGRST205' || code === '42P01'
        ? 'Falta aplicar la migración de puntos de cobro.'
        : (error as {message?: string})?.message ?? 'Supabase no respondió. Vuelve a intentar con conexión.');
    } finally { this.busy.set(false); }
  }
}
