import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const baseUrl = 'http://localhost:8101';
const outDir = 'C:\\tmp\\vandicash-screenshots';

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ executablePath: chromePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 400, height: 820 },  // phone portrait
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
});

const page = await context.newPage();
page.on('pageerror', e => console.log('PAGEERROR:', e.message));
page.on('console', msg => {
  if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text());
});

for (const route of ['/login', '/admin', '/simulador', '/perfil', '/avisos', '/prestamo']) {
  const url = baseUrl + route;
  console.log('Navigating to', url);
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 20000 });
    await page.waitForTimeout(1500);
  } catch (e) {
    console.log('  timeout or nav issue, taking shot anyway:', e.message);
  }
  const file = `${outDir}\\${route.replace(/\//g, '_') || 'root'}.png`;
  await page.screenshot({ path: file, fullPage: true });
  console.log('  saved', file);
}

await browser.close();
console.log('Done.');
