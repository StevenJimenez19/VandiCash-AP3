import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { LenderWorkspaceService } from './lender-workspace.service';
import { OfflineService } from '../offline.service';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
export const authGuard:CanActivateFn=async route=>{
 const auth=inject(AuthService),router=inject(Router);
 const workspace = route.data['lenderWorkspace'] ? inject(LenderWorkspaceService) : null;
 const simulator = route.data['cachedSimulator'] ? inject(OfflineService) : null;
 try {
  if (workspace) {
   if (await workspace.activate()) return true;
   return router.parseUrl(auth.profile$.value?.role === 'client' ? '/prestamo' : '/login');
  }
  if (simulator?.offline) {
   const profile = await simulator.cachedAccess();
   if (profile) { auth.profile$.next(profile); return true; }
   return router.parseUrl('/login');
  }
  await auth.initialize(); const profile=await auth.refresh();
  if(!profile) return router.parseUrl('/login');
  const role=route.data['role'] as string|undefined;
  return !role||profile.role===role ? true : router.parseUrl(profile.role==='lender'?'/admin':'/prestamo');
 }catch(error){
  const failure = error as {status?: number; message?: string};
  if (simulator && (isAuthRetryableFetchError(error) || (failure.status ?? 0) >= 500 ||
      /failed to fetch|networkerror|timed out|tiempo de conexión/i.test(failure.message ?? ''))) {
   const profile = await simulator.cachedAccess();
   if (profile) { auth.profile$.next(profile); return true; }
  }
  return router.parseUrl('/login');
 }
};
