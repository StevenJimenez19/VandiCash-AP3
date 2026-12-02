const allowedOrigins = new Set([
  'http://localhost',
  'https://localhost',
  'capacitor://localhost',
  'http://127.0.0.1:4200',
]);

function isAllowedOrigin(origin) {
  if (allowedOrigins.has(origin)) return true;
  // Live Reload puede usar otro puerto o una IP privada distinta en cada equipo.
  let url;
  try { url = new URL(origin); } catch { return false; }
  if (url.protocol !== 'http:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return false;
  const parts = url.hostname.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10 ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168);
}

function json(data, status = 200, origin = '') {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers.Vary = 'Origin';
  }
  return new Response(JSON.stringify(data), { status, headers });
}

async function readSmallJson(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Cuerpo vacío');
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 2048) {
      await reader.cancel();
      throw new Error('Cuerpo demasiado grande');
    }
    text += decoder.decode(value, { stream: true });
  }
  text += decoder.decode();
  return JSON.parse(text);
}

function valid(item) {
  return item && typeof item === 'object' &&
    // El punto permite sincronizar IDs creados por versiones anteriores sin randomUUID.
    typeof item.id === 'string' && /^[a-zA-Z0-9.-]{1,100}$/.test(item.id) &&
    Number.isInteger(item.monto) && item.monto >= 5000 && item.monto <= 50000 &&
    [3, 6, 12].includes(item.plazo) &&
    ['Quincenal', 'Mensual'].includes(item.frecuencia) &&
    typeof item.creada === 'string' && !Number.isNaN(Date.parse(item.creada)) &&
    item.creada.length <= 40;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') ?? '';
    if (origin && !isAllowedOrigin(origin)) return json({ error: 'Origen no permitido' }, 403);

    if (request.method === 'OPTIONS' && url.pathname === '/simulaciones') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
          Vary: 'Origin',
        },
      });
    }
    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true, service: 'VandiCash AP4 demo' }, 200, origin);
    }
    if (request.method !== 'POST' || url.pathname !== '/simulaciones') {
      return json({ error: 'Ruta no encontrada' }, 404, origin);
    }
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) {
      return json({ error: 'Se requiere JSON' }, 415, origin);
    }
    let item;
    try { item = await readSmallJson(request); }
    catch { return json({ error: 'JSON inválido o demasiado grande' }, 400, origin); }
    if (!valid(item)) return json({ error: 'Simulación inválida' }, 422, origin);

    try {
      // La clave primaria evita duplicados si la app reintenta tras perder la respuesta.
      const result = await env.DB.prepare(
        'INSERT OR IGNORE INTO simulaciones (id, monto, plazo, frecuencia, creada) VALUES (?, ?, ?, ?, ?)'
      ).bind(item.id, item.monto, item.plazo, item.frecuencia, item.creada).run();
      return json({ ok: true, id: item.id, duplicate: result.meta.changes === 0 }, result.meta.changes ? 201 : 200, origin);
    } catch (error) {
      console.error(JSON.stringify({ event: 'd1_insert_failed', message: String(error) }));
      return json({ error: 'No se pudo guardar la simulación' }, 503, origin);
    }
  },
};
