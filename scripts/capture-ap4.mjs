import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const output = path.join(process.cwd(), 'entrega', 'Tarea_4', 'Equipo', 'AP4_EnBuscaDeJSON', 'documentacion', 'capturas');
await mkdir(output, { recursive: true });
const pages = await fetch('http://127.0.0.1:9225/json').then(r => r.json());
const target = pages.find(page => page.type === 'page');
if (!target) throw new Error('Chrome CDP no disponible');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const pending = new Map();
ws.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  const item = pending.get(message.id);
  if (!item) return;
  pending.delete(message.id);
  if (message.error) item.reject(new Error(message.error.message));
  else item.resolve(message.result);
};
function call(method, params = {}) {
  const requestId = ++id;
  ws.send(JSON.stringify({ id: requestId, method, params }));
  return new Promise((resolve, reject) => pending.set(requestId, { resolve, reject }));
}
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function evaluate(expression) {
  const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
  return r.result.value;
}
async function shot(name) {
  const { data } = await call('Page.captureScreenshot', { format: 'png', fromSurface: true });
  await writeFile(path.join(output, name), Buffer.from(data, 'base64'));
}
await call('Page.enable');
await call('Network.enable');
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await call('Page.navigate', { url: 'http://127.0.0.1:4200/simulador' });
await wait(2500);
console.log('online:', await evaluate("document.querySelector('.network-banner')?.innerText"));
await shot('01_navegador_en_linea.png');
await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
await wait(900);
console.log('offline:', await evaluate("document.querySelector('.network-banner')?.innerText"));
await shot('02_navegador_sin_conexion.png');
await evaluate("[...document.querySelectorAll('ion-button')].find(x => x.textContent.includes('Guardar simulación de ejemplo')).click()");
await wait(1200);
console.log('saved:', await evaluate("document.querySelector('.offline-records')?.innerText"));
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 1450, deviceScaleFactor: 1, mobile: true });
await wait(500);
await shot('03_navegador_guardado_offline.png');
await call('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await wait(2500);
console.log('api:', await evaluate("fetch('https://vandicash-ap4-demo.stevenjimenez1909.workers.dev/health').then(async r => `${r.status} ${await r.text()}`).catch(e => String(e))"));
console.log('reconnected:', await evaluate("document.querySelector('.offline-records')?.innerText"));
await shot('04_navegador_reconexion_servidor.png');
ws.close();
