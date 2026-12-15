import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const values={...process.env};
if(existsSync('.env')) for(const line of readFileSync('.env','utf8').split(/\r?\n/)) {
 const match=line.match(/^\s*(SUPABASE_URL|SUPABASE_ANON_KEY)\s*=\s*(.*?)\s*$/);
 if(match && !values[match[1]]) values[match[1]]=match[2].replace(/^(['"])(.*)\1$/,'$2');
}
const url=values.SUPABASE_URL||'',key=values.SUPABASE_ANON_KEY||'';
if(!url||!key) throw new Error('Completa SUPABASE_URL y SUPABASE_ANON_KEY en .env o en el entorno.');
if(!url.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1):/.test(url)) throw new Error('Se requiere HTTPS excepto Supabase local.');
let payload={};try{payload=JSON.parse(Buffer.from(key.split('.')[1]||'','base64url').toString());}catch{}
if(key.startsWith('sb_secret_')||payload.role==='service_role') throw new Error('No se permiten claves privadas en el frontend.');
writeFileSync('src/environments/supabase.config.ts',`// Configuración pública generada; nunca guardar claves privadas.\nexport const supabaseConfig = ${JSON.stringify({supabaseUrl:url,supabaseAnonKey:key})};\n`);
console.log('Configuración pública de Supabase generada.');
