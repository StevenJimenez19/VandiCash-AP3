import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, provideRouter } from '@angular/router';
import { authGuard } from './auth.guard';
import { AuthService } from './auth.service';

describe('Acceso a las rutas de VandiCash', () => {
  const auth = { initialize: vi.fn(), refresh: vi.fn() };

  function navigateAs(role: 'client' | 'lender') {
    const route = { data: { role } } as unknown as ActivatedRouteSnapshot;
    return TestBed.runInInjectionContext(() => authGuard(route, {} as RouterStateSnapshot));
  }

  beforeEach(() => {
    auth.initialize.mockReset().mockResolvedValue(undefined);
    auth.refresh.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
  });

  it('permite que el prestamista abra el panel administrativo', async () => {
    auth.refresh.mockResolvedValue({ role: 'lender' });
    expect(await navigateAs('lender')).toBe(true);
  });

  it('redirige al cliente a sus préstamos si intenta abrir administración', async () => {
    auth.refresh.mockResolvedValue({ role: 'client' });
    const result = await navigateAs('lender');
    expect(result).toEqual(TestBed.inject(Router).parseUrl('/prestamo'));
  });

  it('redirige a iniciar sesión cuando no hay usuario autenticado', async () => {
    auth.refresh.mockResolvedValue(null);
    const result = await navigateAs('lender');
    expect(result).toEqual(TestBed.inject(Router).parseUrl('/login'));
  });

  it('impide el acceso cuando falla la comprobación de la sesión', async () => {
    auth.refresh.mockRejectedValue(new Error('No se pudo comprobar la sesión'));
    const result = await navigateAs('lender');
    expect(result).toEqual(TestBed.inject(Router).parseUrl('/login'));
  });
});
