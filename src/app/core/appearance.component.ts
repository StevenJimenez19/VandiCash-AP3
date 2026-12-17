import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ThemeService } from './theme.service';

@Component({
  selector: 'app-appearance', standalone: true, imports: [CommonModule, FormsModule],
  template: `<section class="appearance-control"><label>Apariencia
    <select aria-label="Apariencia" [ngModel]="theme.preference$ | async" (ngModelChange)="theme.select($event)">
      <option value="light">Modo claro</option><option value="dark">Modo oscuro</option><option value="system">Predeterminado del sistema</option>
    </select></label><p>Se aplica al instante y se conserva en este dispositivo.</p></section>`,
  styles: [`:host{display:block}label{display:grid;gap:8px;color:var(--vc-text);font-size:14px}select{width:100%;min-height:46px;border:1px solid var(--vc-line);border-radius:12px;padding:10px 12px;background:var(--vc-surface);color:var(--vc-text);font:inherit}p{color:var(--vc-muted);font-size:12px;margin:8px 0 0}`],
})
export class AppearanceComponent { constructor(public theme: ThemeService) {} }
