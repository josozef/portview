// Photographs the demo screens (src/app/demo-screens, made-up data) for the public features page.
//
//   1. Start the dev server with Supabase switched off so the proxy lets the page through:
//        NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY= npm run dev
//   2. node scripts/capture-screenshots.mjs [baseUrl]
//
// Writes src/components/marketing/screenshots/<screen>.png at 2x. Needs Playwright with Chromium
// (`npx playwright install chromium` if it isn't installed already).
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// require() so a global Playwright works too (NODE_PATH=$(npm root -g)); it isn't a project dependency.
const { chromium } = createRequire(import.meta.url)("playwright");

const base = process.argv[2] ?? "http://localhost:3000";
const outDir = fileURLToPath(new URL("../src/components/marketing/screenshots/", import.meta.url));
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
await page.goto(`${base}/demo-screens`, { waitUntil: "networkidle" });
await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" }); // dev-tools badge
await page.evaluate(() => document.fonts.ready);

const screens = await page.locator("[data-screen]").evaluateAll((els) => els.map((el) => el.getAttribute("data-screen")));
for (const screen of screens) {
  const path = `${outDir}${screen}.png`;
  await page.locator(`[data-screen="${screen}"]`).screenshot({ path, animations: "disabled" });
  console.log(`wrote ${path}`);
}
await browser.close();
