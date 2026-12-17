import { Installment, Loan, Profile, balance } from './models';

export const COLLECTION_RADII = [50, 100, 200, 500, 1000] as const;
export type CollectionRadius = typeof COLLECTION_RADII[number];

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface CollectionLocation extends Coordinates {
  id: string;
  client_id: string;
  lender_id: string;
  address: string;
  radius_m: CollectionRadius;
  updated_at: string;
}

export interface CollectionStop extends CollectionLocation {
  clientName: string;
  installment?: Installment;
  amount: number;
  state: 'pending' | 'overdue' | 'paid' | 'none';
}

export function distanceMeters(from: Coordinates, to: Coordinates): number {
  const radians = Math.PI / 180;
  const latitude = (to.latitude - from.latitude) * radians;
  const longitude = (to.longitude - from.longitude) * radians;
  const a = Math.sin(latitude / 2) ** 2 + Math.cos(from.latitude * radians)
    * Math.cos(to.latitude * radians) * Math.sin(longitude / 2) ** 2;
  return 6_371_008.8 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function classifyProximity(distance: number, accuracy: number, radius: number): 'inside' | 'outside' | 'uncertain' {
  if (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > radius) return 'uncertain';
  if (distance + accuracy <= radius) return 'inside';
  if (distance - accuracy > radius) return 'outside';
  return 'uncertain';
}

export function collectionStops(
  locations: CollectionLocation[], profiles: Profile[], loans: Loan[], installments: Installment[], today: string,
): CollectionStop[] {
  const clients = new Map(profiles.map(profile => [profile.id, profile.full_name]));
  const loanOwners = new Map(loans.map(loan => [loan.id, loan.client_id]));
  const calendar = new Map<string, Installment[]>();
  for (const installment of installments) {
    const client = loanOwners.get(installment.loan_id);
    if (!client) continue;
    const rows = calendar.get(client) ?? [];
    rows.push(installment);
    calendar.set(client, rows);
  }
  return locations.map(location => {
    const rows = calendar.get(location.client_id) ?? [];
    rows.sort((a, b) => a.due_date.localeCompare(b.due_date) || a.number - b.number);
    const due = rows.find(row => balance(row) > 0);
    return {
      ...location,
      clientName: clients.get(location.client_id) || 'Cliente',
      installment: due ?? rows.at(-1),
      amount: due ? balance(due) : 0,
      state: due ? (due.due_date < today ? 'overdue' : 'pending') : rows.length ? 'paid' : 'none',
    };
  });
}
