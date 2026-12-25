// The picture that stands for Limn in a link: the first screen when the author has answered, 1200 by 630. Run it again after scripts/home-city.mjs.
// PLAYWRIGHT=<playwright-core/index.mjs> node scripts/home-card.mjs http://localhost:3000
import { fileURLToPath } from "node:url";
const { chromium } = await import(process.env.PLAYWRIGHT ?? "playwright-core");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });
await page.route("**/api/health", (route) => route.fulfill({ json: { live: true } }));
await page.goto(process.argv[2] ?? "http://localhost:3000", { waitUntil: "load" });
// Only what can be read when the picture is small: no menu, no field, nothing to press.
await page.addStyleTag({ content: `
  header nav, form, [class*=actions], h1 + p { display: none !important; }
  [class*=hero] { --tall: 630px !important; --wide: 700px !important; padding-top: 104px !important; }
  header .wordmark { font-size: 40px; line-height: 44px; }
  h1 { font-size: 68px !important; }
  [class*=sheet] { width: 560px; margin-top: 30px !important; padding: 24px 30px 26px !important; }
  [class*=who] { font-size: 20px !important; } h2[class*=who] { font-size: 34px !important; }
  [class*=belief] { font-size: 28px !important; white-space: nowrap; }
  [class*=line][data-size] { font-size: 46px !important; }
  [class*=where] { font-size: 21px !important; margin-top: 12px !important; }
` });
await page.evaluate(() => Promise.all([...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight).map((i) => i.decode())));
await page.waitForTimeout(300);
await page.screenshot({ path: fileURLToPath(new URL("../src/app/opengraph-image.png", import.meta.url)) });
await browser.close();