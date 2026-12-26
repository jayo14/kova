// Records a page scrolling top to bottom, and takes a still of each screenful,
// on desktop and phone. Usage: node record.js http://localhost:3000 out-dir
const { chromium } = require("playwright");

const [url, out = "bucky-review"] = process.argv.slice(2);
if (!url) {
  console.error("usage: node record.js <url> [out-dir]");
  process.exit(1);
}

(async () => {
  const browser = await chromium.launch();
  for (const [name, width, height] of [["desktop", 1440, 900], ["mobile", 390, 844]]) {
    const context = await browser.newContext({
      viewport: { width, height },
      recordVideo: { dir: out, size: { width, height } },
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(url);
    await page.waitForTimeout(3500);
    await page.addStyleTag({ content: "html{scroll-behavior:auto!important}" });
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    for (let y = 0, shot = 0; ; y += height * 0.9, shot++) {
      const to = Math.min(y, total);
      // Glide there, so scroll-driven animation shows in the recording.
      await page.evaluate((target) => new Promise((done) => {
        const from = scrollY;
        const start = performance.now();
        const step = (now) => {
          const k = Math.min(1, (now - start) / 1400);
          scrollTo(0, from + (target - from) * k);
          if (k < 1) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      }), to);
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${out}/${name}-${String(shot).padStart(2, "0")}.png` });
      if (to >= total) break;
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const video = page.video();
    await context.close();
    await video.saveAs(`${out}/${name}.webm`);
    console.log(`${name}: sideways overflow ${overflow}px, page errors ${JSON.stringify(errors)}`);
  }
  await browser.close();
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
