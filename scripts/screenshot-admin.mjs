import { chromium } from 'playwright-core';
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const outDir = 'C:\\tmp\\vandicash-screenshots';
const browser = await chromium.launch({ executablePath: chromePath, headless: true });
const context = await browser.newContext({ viewport: { width: 400, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
page.on('pageerror', e => console.log('PAGEERROR:', e.message));
page.on('console', msg => { if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text()); });
await page.goto('http://localhost:8101/admin?__bypass=1', { waitUntil: 'domcontentloaded', timeout: 15000 });
await page.waitForTimeout(4000);
await page.screenshot({ path: `${outDir}\\admin-bypassed.png`, fullPage: true });
const dom = await page.evaluate(() => ({
  url: location.pathname + location.search,
  footer: !!document.querySelector('ion-footer, .admin-footer'),
  footerVisible: !!document.querySelector('ion-footer') && window.getComputedStyle(document.querySelector('ion-footer')).display !== 'none',
  navLinks: Array.from(document.querySelectorAll('.admin-footer a')).map(a => a.textContent.trim()),
  loaded: document.querySelector('.loading') ? 'spinner' : document.querySelector('.content-pane') ? 'loaded' : 'empty',
}));
console.log(JSON.stringify(dom, null, 2));
await browser.close();
