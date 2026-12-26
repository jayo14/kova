// Records real footage for the intro video: Kova checking the demo shop, and
// the shop screens in the order Kova works through them.
// Needs Kova on :3000 and the demo shop at SHOP; see README.md.
const fs = require("fs");
const { chromium } = require("playwright");

const KOVA = process.env.KOVA || "http://localhost:3000";
const SHOP = process.env.SHOP || "http://sunnybakes.example";
const TAG_FILE = process.env.OWNER_TAG_FILE || "owner_tag.txt";
const OUT = `${__dirname}/public/footage`;
const steps = {};

async function shot(page, name, targets = {}) {
  const boxes = {};
  for (const [key, locator] of Object.entries(targets)) {
    const box = await locator.first().boundingBox();
    if (box) boxes[key] = box;
  }
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: "jpeg", quality: 90 });
  steps[name] = boxes;
  console.log("shot", name, Object.keys(boxes).join(","));
}

async function type(page, locator, text, name, every = 2) {
  await locator.click();
  for (let i = 0; i < text.length; i++) {
    await page.keyboard.type(text[i]);
    if ((i + 1) % every === 0 || i === text.length - 1) await shot(page, `${name}-${i + 1}`, { field: locator });
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.rmSync(TAG_FILE, { force: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
  const page = await context.newPage();
  const hideDevBadge = () => page.addStyleTag({ content: "nextjs-portal{display:none!important}" });

  // 1. The shop, the way Kova works through it.
  await page.goto(SHOP);
  await shot(page, "shop-home", { plans: page.locator("nav >> text=Plans"), cta: page.locator(".cta") });
  await page.goto(`${SHOP}/signup`);
  const email = page.locator("input[name=email]");
  const password = page.locator("input[name=password]");
  const create = page.locator("button");
  await shot(page, "shop-signup", { email, password, button: create });
  await type(page, email, "kova-test@example.com", "shop-email");
  await type(page, password, "a-made-up-password", "shop-password", 3);
  await shot(page, "shop-ready", { button: create });
  await page.goto(`${SHOP}/pricing`);
  const buy = page.locator("button.buy");
  await shot(page, "shop-pricing", { buy });
  await buy.click();
  await page.waitForTimeout(800);
  await shot(page, "shop-pricing-after", { buy });

  // 2. Kova itself, run for real against that shop.
  await page.goto(KOVA, { timeout: 120000 });
  await hideDevBadge();
  await page.waitForTimeout(2500);
  const input = page.locator("#app-url");
  const go = page.locator("button[type=submit]:has-text('Check my app')");
  await shot(page, "kova-home", { input, button: go });
  await type(page, input, "http://sunnybakes.example", "kova-link");
  await go.click();
  await page.waitForURL(/\/check\//, { timeout: 90000 });
  await hideDevBadge();
  await page.waitForTimeout(1200);
  await shot(page, "kova-running");
  await page.waitForSelector("text=Check this every day", { timeout: 120000 });
  await page.waitForTimeout(800);
  await shot(page, "kova-first");

  const tag = (await page.locator("main").innerText()).match(/<meta name="kova-verification"[^>]*>/);
  if (!tag) throw new Error("no ownership tag on the page");
  fs.writeFileSync(TAG_FILE, tag[0]);
  await page.check("input[type=checkbox]");
  await page.click("text=Check my forms");
  await page.waitForSelector("text=Check this every day", { state: "detached", timeout: 30000 }).catch(() => {});
  await page.waitForSelector("text=Check this every day", { timeout: 180000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/kova-full.jpg`, type: "jpeg", quality: 90, fullPage: true });
  const fix = page.locator("button:has-text('Copy fix prompt')").first();
  await fix.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(500);
  await shot(page, "kova-broken", { fix });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await fix.click();
  await page.waitForTimeout(300);
  await shot(page, "kova-copied");
  steps.fixPrompt = await page.evaluate(() => navigator.clipboard.readText()).catch(() => "");
  steps.report = await page.locator("main").innerText();

  fs.writeFileSync(`${OUT}/steps.json`, JSON.stringify(steps, null, 1));
  await browser.close();
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
