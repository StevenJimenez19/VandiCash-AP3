import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const baseUrl = 'http://localhost:8101';
const outDir = 'C:\\tmp\\vandicash-screenshots';

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ executablePath: chromePath, headless: true });
const context = await browser.newContext({
  viewport: { width: 400, height: 820 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});

// Intercept Supabase auth calls and return a fake authenticated session
await context.route(/vfgjvhisgucodreslkgo\.supabase\.co.*\/auth\/v1\/user/, route => {
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      id: '10000000-0000-0000-0000-000000000001',
      email: 'test@example.test',
      aud: 'authenticated',
      role: 'authenticated',
      user_metadata: {},
      app_metadata: {},
      created_at: '2026-12-16T00:00:00Z',
    }),
  });
});
await context.route(/vfgjvhisgucodreslkgo\.supabase\.co.*\/rest\/v1\/profiles.*/, route => {
  route.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify({
      id: '10000000-0000-0000-0000-000000000001',
      role: 'lender', active: true, full_name: 'Prestamista de prueba', phone: '', address: '', identification: '',
    }),
  });
});
// Stub all other supabase calls to return empty data
await context.route(/vfgjvhisgucodreslkgo\.supabase\.co\//, route => {
  route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
});

const page = await context.newPage();
page.on('pageerror', e => console.log('PAGEERROR:', e.message));
page.on('console', msg => { if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text()); });

// Prime localStorage with a fake session BEFORE loading the app
await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });
await page.evaluate(() => {
  const fakeSession = {
    access_token: 'fake-token',
    token_type: 'bearer',
    expires_at: Math.floor(Date.now()/1000) + 3600,
    refresh_token: 'fake-refresh',
    user: {
      id: '10000000-0000-0000-0000-000000000001',
      email: 'test@example.test',
      aud: 'authenticated',
      role: 'authenticated',
      user_metadata: {},
      app_metadata: {},
      created_at: '2026-12-16T00:00:00Z',
    },
  };
  localStorage.setItem('sb-vfgjvhisgucodreslkgo-auth-token', JSON.stringify(fakeSession));
});

for (const route of ['/admin', '/perfil']) {
  console.log('Navigating to', route);
  try {
    await page.goto(baseUrl + route, { waitUntil: 'networkidle', timeout: 15000 });
  } catch (e) {
    console.log('  nav timed out, continuing:', e.message);
  }
  await page.waitForTimeout(2500);
  const file = `${outDir}\\mock_${route.replace(/\//g, '_')}.png`;
  await page.screenshot({ path: file, fullPage: true });
  console.log('  saved', file);
  const dom = await page.evaluate(() => ({
    url: location.pathname,
    hasFooter: !!document.querySelector('ion-footer'),
    footerVisible: !!document.querySelector('ion-footer') && window.getComputedStyle(document.querySelector('ion-footer')).display !== 'none',
    footerHTML: document.querySelector('ion-footer')?.outerHTML?.slice(0, 200),
  }));
  console.log('  DOM:', JSON.stringify(dom));
}

await browser.close();
