import { ThemeService, APPEARANCE_KEY } from './theme.service';

describe('Apariencia global y persistente', () => {
  let media: {matches: boolean; addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn>};
  let theme: ThemeService;
  beforeEach(() => {
    localStorage.clear();
    media = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(media));
    theme = new ThemeService();
  });
  afterEach(() => { theme.ngOnDestroy(); vi.unstubAllGlobals(); localStorage.clear(); });
  it('aplica oscuro a la raíz y restaura la selección al reiniciar', () => {
    theme.select('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(document.documentElement.classList.contains('ion-palette-dark')).toBe(true);
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe('dark');
    const restored = new ThemeService();
    expect(restored.preference$.value).toBe('dark');
    restored.ngOnDestroy();
  });
  it('sigue al sistema solo cuando esa opción está seleccionada', () => {
    const changed = media.addEventListener.mock.calls[0][1] as () => void;
    media.matches = true;
    changed();
    expect(theme.dark$.value).toBe(true);
    theme.select('light');
    changed();
    expect(theme.dark$.value).toBe(false);
    theme.select('system');
    expect(theme.dark$.value).toBe(true);
  });
  it('elimina el listener de apariencia al destruirse', () => {
    theme.ngOnDestroy();
    expect(media.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });
});
