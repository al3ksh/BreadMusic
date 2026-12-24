// Renders the link preview (Open Graph) image from the live landing hero.
// Run next to a dev server: PREVIEW_URL=http://localhost:3000 node preview/share.mjs
import { chromium } from '@playwright/test';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:3180';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.addInitScript(() => localStorage.setItem('bread_cookie_notice_v1', 'accepted'));
  await page.goto(base, { timeout: 60000 });
  await page.addStyleTag({ content: `
    header, header *, aside, nextjs-portal, [class*=heroMore], [class*=heroActions], [class*=heroFoot], [class*=breadSky] { visibility: hidden !important; }
    [class*=__hero] h1 { translate: 0 36px; }
    [class*=heroLine] { translate: 0 54px; font-size: 58px !important; line-height: 1.1 !important; }
  ` });
  await page.waitForTimeout(4900);
  await page.screenshot({ path: process.argv[2] || 'public/assets/landing-preview/share.jpg', type: 'jpeg', quality: 92 });
} finally {
  await browser.close();
}
