import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { SupabaseService } from './supabase.service';
import { Profile } from './models';

@Injectable({providedIn:'root'})
export class AuthService {
 readonly profile$=new BehaviorSubject<Profile|null>(null);
 private initialized?: Promise<void>;
 private listening = false;
 recovery=false;
 constructor(public backend:SupabaseService,private router:Router) {}
 initialize():Promise<void> {
  return this.initialized ??= this.restore().catch(error => {
   this.initialized = undefined;
   throw error;
  });
 }
 listen():void {
  if (!this.backend.configured || this.listening) return;
  this.listening = true;
  this.backend.client.auth.onAuthStateChange((event, session) => {
   if (event === 'PASSWORD_RECOVERY') this.recovery = true;
   if (event === 'SIGNED_OUT' || (session && session.user.id !== this.profile$.value?.id)) this.profile$.next(null);
  });
 }
 private async restore():Promise<void> {
  if (!this.backend.configured) return;
  this.listen();
  if (localStorage.getItem(this.backend.logoutKey)) return;
  const {data,error}=await this.backend.client.auth.getSession();
  if(error) throw error;
  if(data.session) await this.refresh();
 }
 async refresh():Promise<Profile|null> {
  if (this.backend.configured && localStorage.getItem(this.backend.logoutKey)) return null;
  const {data:auth,error:authError}=await this.backend.client.auth.getUser();
  if(authError) throw authError;
  if(!auth.user) {this.profile$.next(null);return null;}
  const {data,error,status}=await this.backend.client.from('profiles').select('*').eq('id',auth.user.id).single();
  if(error) throw {...error,status};
  if (this.backend.storedUser() !== auth.user.id) return null;
  const profile=data as Profile;
  this.profile$.next(profile.active?profile:null);
  if(!profile.active) throw new Error('Tu cuenta está inactiva. Contacta al prestamista.');
  return profile;
 }
 async login(email:string,password:string):Promise<void> {
  const {error}=await this.backend.client.auth.signInWithPassword({email:email.trim(),password});
  if(error) throw error;
  localStorage.removeItem(this.backend.logoutKey);
  await this.refresh(); await this.router.navigateByUrl(this.profile$.value?.role==='lender'?'/admin':'/prestamo');
 }
 async register(email:string,password:string,name:string):Promise<void> {
  const {error}=await this.backend.client.auth.signUp({email:email.trim(),password,options:{data:{full_name:name},emailRedirectTo:window.location.origin+'/login'}});
  if(error) throw error;
 }
 async reset(email:string):Promise<void> {
  const {error}=await this.backend.client.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+'/login'}); if(error) throw error;
 }
 async password(password:string):Promise<void> {const {error}=await this.backend.client.auth.updateUser({password});if(error) throw error;this.recovery=false;}
 async logout():Promise<void> {
  // Retira primero el acceso a la cartera en este dispositivo, incluso si no responde Auth.
  localStorage.setItem(this.backend.logoutKey, '1');
  this.profile$.next(null);
  try { await this.backend.client.auth.signOut({scope:'local'}); }
  finally {
   localStorage.removeItem(this.backend.sessionKey);
   await this.router.navigateByUrl('/login');
  }
 }
}
