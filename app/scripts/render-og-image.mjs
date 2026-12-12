// Renders scripts/og-image.html to public/og-image.png (1200 by 630), the link preview image.
// Run from app/: node scripts/render-og-image.mjs  (set PW_CHANNEL=msedge to use the installed Edge).
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const page_url = new URL('./og-image.html', import.meta.url);
const out = fileURLToPath(new URL('../public/og-image.png', import.meta.url));
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(page_url.href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out, type: 'png' });
await browser.close();
console.log(`wrote ${out}`);
