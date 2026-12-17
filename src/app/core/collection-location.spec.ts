import { classifyProximity, collectionStops, distanceMeters } from './collection-location';
import { Installment, Loan } from './models';

describe('Ruta de cobros', () => {
  it('calcula la distancia en metros y cruza el antimeridiano por el camino corto', () => {
    expect(distanceMeters({latitude: 0, longitude: 0}, {latitude: 1, longitude: 0})).toBeCloseTo(111195, 0);
    expect(distanceMeters({latitude: 0, longitude: 179.999}, {latitude: 0, longitude: -179.999})).toBeCloseTo(222.39, 1);
    expect(distanceMeters({latitude: 18, longitude: -69}, {latitude: 18, longitude: -69})).toBe(0);
  });

  it('considera la precisión antes de reportar una entrada o salida', () => {
    expect(classifyProximity(25, 10, 100)).toBe('inside');
    expect(classifyProximity(125, 10, 100)).toBe('outside');
    expect(classifyProximity(95, 10, 100)).toBe('uncertain');
    expect(classifyProximity(0, 300, 100)).toBe('uncertain');
  });

  it('vincula un punto autorizado con su primera cuota abierta y distingue una cartera pagada', () => {
    const base = {latitude: 18, longitude: -69, address: 'Fixture', lender_id: 'lender', radius_m: 100 as const, updated_at: ''};
    const locations = ['client-a','client-b','client-c'].map(client_id => ({...base, id: client_id, client_id}));
    const loans = [{id:'a', client_id:'client-a'}, {id:'b', client_id:'client-b'}] as Loan[];
    const rows = [
      {id:'future',loan_id:'a',number:2,due_date:'2026-12-20',principal:100,interest:0,paid_principal:0,paid_interest:0},
      {id:'due',loan_id:'a',number:1,due_date:'2026-12-10',principal:100,interest:10,paid_principal:20,paid_interest:5},
      {id:'paid',loan_id:'b',number:1,due_date:'2026-12-10',principal:100,interest:0,paid_principal:100,paid_interest:0},
    ] as Installment[];
    expect(collectionStops(locations, [], loans, rows, '2026-12-14').map(stop => [stop.installment?.id, stop.state, stop.amount]))
      .toEqual([['due','overdue',85],['paid','paid',0],[undefined,'none',0]]);
  });
});
