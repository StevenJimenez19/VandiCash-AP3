import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';

const routes: Routes = [
  { path: 'admin', canActivate: [authGuard], data: { role: 'lender', lenderWorkspace: true }, loadComponent: () => import('./admin/admin.page').then(m => m.AdminPage) },
  {
    path: 'login',
    loadChildren: () => import('./login/login.module').then(m => m.LoginPageModule)
  },
  {
    path: 'perfil',
    data: { cachedSimulator: true },
    canActivate: [authGuard],
    loadChildren: () => import('./perfil/perfil.module').then(m => m.PerfilPageModule)
  },
  {
    path: 'simulador',
    canActivate: [authGuard],
    data: { cachedSimulator: true },
    loadChildren: () => import('./home/home.module').then( m => m.HomePageModule)
  },
  {
    path: 'avisos',
    data: { cachedSimulator: true },
    canActivate: [authGuard],
    loadChildren: () => import('./avisos/avisos.module').then(m => m.AvisosPageModule)
  },
  {
    path: 'prestamo',
    data: { cachedSimulator: true },
    canActivate: [authGuard],
    loadComponent: () => import('./management/management.page').then(m => m.ManagementPage)
  },
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })
  ],
  exports: [RouterModule]
})
export class AppRoutingModule { }
