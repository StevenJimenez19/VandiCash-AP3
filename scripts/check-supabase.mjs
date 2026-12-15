import { supabaseConfig } from '../src/environments/supabase.config.ts';
import assert from 'node:assert/strict';

const {supabaseUrl,supabaseAnonKey}=supabaseConfig;
assert.ok(supabaseUrl && supabaseAnonKey, 'Ejecuta npm run configure primero.');
for(const path of ['/auth/v1/settings','/rest/v1/profiles?select=id&limit=1','/rest/v1/loans?select=id&limit=1']) {
 const response=await fetch(supabaseUrl+path,{headers:{apikey:supabaseAnonKey},signal:AbortSignal.timeout(15000)});
 const data=await response.json();
 if(path.includes('settings')) {
  assert.equal(response.status,200);assert.equal(data.external.email,true);
  console.log(JSON.stringify({auth:'OK',email_enabled:true,email_confirmation_required:!data.mailer_autoconfirm}));
 } else {
  assert.equal(response.status,401);assert.equal(data.code,'42501');
  console.log(JSON.stringify({path,status:response.status,unauthenticated_access:'DENIED'}));
 }
}
