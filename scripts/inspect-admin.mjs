import { chromium } from 'playwright-core';
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser = await chromium.launch({ executablePath: chromePath, headless: true });
const context = await browser.newContext({ viewport: { width: 400, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
await page.goto('http://localhost:8101/admin?__bypass=1', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
const dom = await page.evaluate(() => {
  const elemsAtTopLeft = [];
  // Find elements at position (20, 20) and (10, 10)
  const el1 = document.elementFromPoint(20, 20);
  const el2 = document.elementFromPoint(50, 10);
  const el3 = document.elementFromPoint(10, 5);
  const describe = (el) => el ? {
    tag: el.tagName,
    class: el.className?.toString()?.slice(0, 80),
    text: el.textContent?.slice(0, 40),
    rect: el.getBoundingClientRect().toJSON(),
  } : null;
  const ionMenus = Array.from(document.querySelectorAll('ion-menu')).map(m => ({
    disabled: m.disabled,
    open: m.hasAttribute('open'),
    type: m.getAttribute('type'),
    display: window.getComputedStyle(m).display,
    visibility: window.getComputedStyle(m).visibility,
    rect: m.getBoundingClientRect().toJSON(),
  }));
  const topVandicash = Array.from(document.querySelectorAll('ion-title, .brand, .brand-vandi, span.brand-vandi, h1, h2, span'))
    .filter(el => {
      const txt = el.textContent?.trim() || '';
      const rect = el.getBoundingClientRect();
      return txt.includes('vandi') && txt.length < 30 && rect.top < 100;
    })
    .map(describe);
  return { elemsAtTopLeft: [describe(el1), describe(el2), describe(el3)], ionMenus, topVandicash };
});
console.log(JSON.stringify(dom, null, 2));
await browser.close();
