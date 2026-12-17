import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

export type Appearance = 'light' | 'dark' | 'system';
export const APPEARANCE_KEY = 'vandicash-appearance';
export function validAppearance(value: unknown): value is Appearance {
  return value === 'light' || value === 'dark' || value === 'system';
}

@Injectable({ providedIn: 'root' })
export class ThemeService implements OnDestroy {
  readonly preference$ = new BehaviorSubject<Appearance>('system');
  readonly dark$ = new BehaviorSubject(false);
  private readonly media = window.matchMedia('(prefers-color-scheme: dark)');
  private readonly changed = () => this.apply();
  private nativeUpdate = Promise.resolve();

  constructor() {
    try {
      const saved = localStorage.getItem(APPEARANCE_KEY);
      if (validAppearance(saved)) this.preference$.next(saved);
    } catch { /* La apariencia funciona también sin almacenamiento disponible. */ }
    this.media.addEventListener('change', this.changed);
    this.apply();
  }

  select(preference: Appearance): void {
    if (!validAppearance(preference)) return;
    this.preference$.next(preference);
    try { localStorage.setItem(APPEARANCE_KEY, preference); } catch { /* Mantener la selección de esta sesión. */ }
    this.apply();
  }

  private apply(): void {
    const dark = this.preference$.value === 'dark' || this.preference$.value === 'system' && this.media.matches;
    this.dark$.next(dark);
    document.documentElement.classList.toggle('ion-palette-dark', dark);
    document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#14251f' : '#f8f7f2');
    if (Capacitor.isNativePlatform()) {
      // Serializar los cambios rápidos evita que una respuesta antigua cambie los iconos.
      this.nativeUpdate = this.nativeUpdate.then(async () => {
        const current = this.dark$.value;
        await StatusBar.setStyle({ style: current ? Style.Dark : Style.Light });
        await StatusBar.setBackgroundColor({ color: current ? '#14251f' : '#f8f7f2' });
      }).catch(() => undefined);
    }
  }

  ngOnDestroy(): void { this.media.removeEventListener('change', this.changed); }
}
