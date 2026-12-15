import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

@Injectable({providedIn:'root'})
export class SupabaseService {
 private instance?: SupabaseClient;
 get configured(): boolean { return !!environment.supabaseUrl && !!environment.supabaseAnonKey; }
 get sessionKey(): string { return `sb-${new URL(environment.supabaseUrl).hostname.split('.')[0]}-auth-token`; }
 get logoutKey(): string { return `${this.sessionKey}:locked`; }
 storedUser(): string | undefined {
  if (!this.configured) return;
  try {
   if (localStorage.getItem(this.logoutKey)) return;
   const session = JSON.parse(localStorage.getItem(this.sessionKey) || 'null');
   if (session?.access_token && session?.refresh_token) return session.user?.id;
  } catch { return undefined; }
  return undefined;
 }
 get client(): SupabaseClient {
  if (!this.configured) throw new Error('Configura SUPABASE_URL y SUPABASE_ANON_KEY. Consulta el informe de VandiCash en el repositorio.');
  return this.instance ??= createClient(environment.supabaseUrl, environment.supabaseAnonKey, {
   auth: { storageKey: this.sessionKey, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
   global: { fetch: fetchWithTimeout },
  });
 }
 async registerClient(email:string,password:string,name:string):Promise<string> {
  // Una sesión secundaria nunca reemplaza la sesión del prestamista.
  const secondary=createClient(environment.supabaseUrl,environment.supabaseAnonKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'vandicash-registration'}});
  const {data,error}=await secondary.auth.signUp({email:email.trim(),password,options:{data:{full_name:name}}});
  if(error) throw error;
  if(!data.user) throw new Error('No se pudo registrar el cliente.');
  if(data.session) await secondary.auth.signOut({scope:'local'});
  return data.user.id;
 }
}

async function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
 const controller = new AbortController();
 const abort = () => controller.abort(init?.signal?.reason);
 if (init?.signal?.aborted) abort();
 init?.signal?.addEventListener('abort', abort, { once: true });
 const timer = setTimeout(() => controller.abort(new DOMException('Tiempo de conexión agotado', 'TimeoutError')), 8000);
 try {
  return await fetch(input, { ...init, signal: controller.signal });
 } finally {
  clearTimeout(timer);
  init?.signal?.removeEventListener('abort', abort);
 }
}
