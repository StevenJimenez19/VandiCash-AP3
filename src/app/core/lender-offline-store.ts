import { Injectable } from '@angular/core';
import { LenderSettings } from './admin-tools';
import { LendingService } from './lending.service';
import { Installment, Notice, Profile, balance } from './models';
import type { CollectionLocation } from './collection-location';

export interface RegistrationDraft { id: string; name: string; email: string }
export interface AuditOperation { id: number; action: string; entity_id: string; created_at: string }

export interface LenderSnapshot {
  profile: Profile;
  data: Awaited<ReturnType<LendingService['snapshot']>>;
  settings?: LenderSettings;
  notices: Notice[];
  audit?: AuditOperation[];
  collectionLocations?: CollectionLocation[];
  collectionLocationsError?: string;
  registrations: RegistrationDraft[];
  email: string;
  downloadedAt: number;
  queueSupported: boolean;
}

export interface OperationPayload {
  payment: { loan: string; installment: string | null; amount: number; method: string; reference: string; paidAt: string };
  loan: { client: string; principal: number; rate: number; months: number; frequency: string; start: string; request: string | null };
  registration: { name: string; email: string };
  association: { client: string; active: boolean; identification?: string };
  contact: { client: string; name: string; phone: string; address: string };
  profile: { name: string; phone: string; address: string };
  settings: { rate: number; months: number; frequency: string; theme: string };
  reject: { request: string; note: string };
}

export type OperationKind = keyof OperationPayload;
export type OperationStatus = 'pending' | 'syncing' | 'synced' | 'error' | 'conflict';
type OperationInput = { [K in OperationKind]: { kind: K; payload: OperationPayload[K] } }[OperationKind];
export type LenderOperation = OperationInput & {
  id: string;
  actor: string;
  createdAt: string;
  status: OperationStatus;
  attempts: number;
  expected: Record<string, string | number | boolean | null>;
  error?: string;
  entity?: string;
  reviewed?: boolean;
};

export interface LenderCache {
  snapshot?: LenderSnapshot;
  operations: LenderOperation[];
}

export function awaitingServer(operation: LenderOperation): boolean {
  return operation.status === 'pending' || operation.status === 'syncing' || operation.status === 'error';
}

export function projectedInstallments(cache: LenderCache): Installment[] {
  if (!cache.snapshot) return [];
  const { installments, payments } = cache.snapshot.data;
  const projected = installments.map(row => ({ ...row }));
  for (const operation of cache.operations) {
    if (operation.kind !== 'payment' || operation.status === 'conflict') continue;
    if (payments.some(payment => payment.id === operation.entity || payment.idempotency_key === operation.id)) continue;
    const { loan, installment, amount } = operation.payload;
    const rows = projected.filter(row => row.loan_id === loan && (!installment || installment === row.id))
      .sort((a, b) => a.number - b.number);
    // Apply the same allocation as record_payment, in cents, only to the expected balance.
    if (selectedBalance(rows) !== operation.expected['balance']) continue;
    let remaining = Math.round(amount * 100);
    for (const row of rows) {
      const interest = Math.min(remaining, Math.round((row.interest - row.paid_interest) * 100));
      remaining -= interest;
      const principal = Math.min(remaining, Math.round((row.principal - row.paid_principal) * 100));
      remaining -= principal;
      row.paid_interest = (Math.round(row.paid_interest * 100) + interest) / 100;
      row.paid_principal = (Math.round(row.paid_principal * 100) + principal) / 100;
      if (!remaining) break;
    }
  }
  return projected;
}

export function selectedBalance(rows: Installment[], loan?: string, installment?: string | null): number {
  return rows.reduce((cents, row) => {
    if ((loan && row.loan_id !== loan) || (installment && row.id !== installment)) return cents;
    return cents + Math.round(balance(row) * 100);
  }, 0) / 100;
}

export class AccountOfflineStore<T> {
  private database?: Promise<IDBDatabase>;

  constructor(private readonly databaseName: string, private readonly empty: () => T) {}

  async read(user: string): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const request = db.transaction('accounts').objectStore('accounts').get(user);
      request.onsuccess = () => resolve(request.result ?? this.empty());
      request.onerror = () => reject(request.error);
    });
  }

  async update(user: string, mutate: (cache: T) => void): Promise<T> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('accounts', 'readwrite');
      const store = transaction.objectStore('accounts');
      const request = store.get(user);
      let result: T;
      let failure: unknown;
      request.onsuccess = () => {
        try {
          result = request.result ?? this.empty();
          mutate(result);
          store.put(result, user);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(failure ?? transaction.error);
    });
  }

  private open(): Promise<IDBDatabase> {
    return this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.databaseName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('accounts');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Cierra las otras ventanas de VandiCash y vuelve a abrir la app.'));
    }).catch(error => {
      this.database = undefined;
      throw error;
    });
  }
}

@Injectable({ providedIn: 'root' })
export class LenderOfflineStore extends AccountOfflineStore<LenderCache> {
  constructor() { super('vandicash-lender', () => ({ operations: [] })); }
}
