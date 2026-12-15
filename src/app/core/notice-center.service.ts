import { Injectable } from '@angular/core';
import { BehaviorSubject, distinctUntilChanged, map } from 'rxjs';
import { AuthService } from './auth.service';
import { LendingService } from './lending.service';
import { Notice } from './models';
import { AccountOfflineStore } from './lender-offline-store';

@Injectable({ providedIn: 'root' })
export class NoticeCenter {
  readonly notices$ = new BehaviorSubject<Notice[]>([]);
  readonly unread$ = this.notices$.pipe(map(rows => rows.filter(row => !row.read_at).length), distinctUntilChanged());
  readonly message$ = new BehaviorSubject('');
  readonly fresh$ = new BehaviorSubject(false);
  private readonly store = new AccountOfflineStore<{ rows: Notice[] }>('vandicash-notices', () => ({ rows: [] }));
  private actor?: string;
  private run = 0;
  private revision = 0;
  private pending?: Promise<void>;

  constructor(private auth: AuthService, private lending: LendingService) {
    auth.profile$.pipe(distinctUntilChanged((a, b) => a?.id === b?.id)).subscribe(profile => {
      this.actor = profile?.id;
      const run = ++this.run;
      this.pending = undefined;
      this.notices$.next([]);
      this.fresh$.next(false);
      this.message$.next('');
      if (profile) void this.restore(profile.id, run);
    });
    lending.refreshWhileVisible(() => void this.refresh());
  }

  private async restore(actor: string, run: number): Promise<void> {
    const cache = await this.store.read(actor).catch(() => ({ rows: [] as Notice[] }));
    if (run !== this.run) return;
    this.notices$.next(cache.rows);
    await this.refresh();
  }

  refresh(): Promise<void> {
    if (!this.actor) return Promise.resolve();
    if (this.pending) return this.pending;
    const actor = this.actor, run = this.run;
    const task = this.download(actor, run).finally(() => { if (this.pending === task) this.pending = undefined; });
    return this.pending = task;
  }

  private async download(actor: string, run: number): Promise<void> {
    const revision = this.revision;
    try {
      if (!navigator.onLine) throw new Error('offline');
      const rows = await this.lending.notices();
      if (run !== this.run || revision !== this.revision) return;
      const previous = new Set(this.notices$.value.map(row => row.id));
      if (rows.some(row => !row.read_at && !previous.has(row.id))) this.fresh$.next(true);
      await this.publish(actor, run, rows);
      if (run === this.run) this.message$.next('');
    } catch {
      if (run === this.run) this.message$.next('Sin conexión con Supabase. Se muestran los avisos guardados; las lecturas y eliminaciones requieren conexión.');
    }
  }

  private async publish(actor: string, run: number, rows: Notice[]): Promise<void> {
    if (run !== this.run) return;
    const unique = [...new Map(rows.filter(row => !row.deleted_at).map(row => [row.id, row])).values()]
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    this.notices$.next(unique);
    await this.store.update(actor, cache => { cache.rows = unique; });
  }

  async read(id: string): Promise<void> {
    const actor = this.actor, run = this.run;
    if (!actor) return;
    await this.pending;
    if (run !== this.run) return;
    const read_at = await this.lending.readNotice(id);
    ++this.revision;
    await this.publish(actor, run, this.notices$.value.map(row => row.id === id ? { ...row, read_at } : row));
  }

  async readAll(): Promise<void> {
    const run = this.run;
    for (const row of this.notices$.value.filter(row => !row.read_at)) {
      if (run !== this.run) return;
      await this.read(row.id);
    }
  }

  async remove(id: string): Promise<void> {
    const actor = this.actor, run = this.run;
    if (!actor) return;
    await this.pending;
    if (run !== this.run) return;
    await this.lending.archiveNotice(id);
    ++this.revision;
    await this.publish(actor, run, this.notices$.value.filter(row => row.id !== id));
  }
}
