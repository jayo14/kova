// Downloads the three typefaces (SIL Open Font License) into public/fonts.
const fs = require("fs");
const { execFileSync } = require("child_process");

const FONTS = {
  heading: "Bricolage+Grotesque:wght@700",
  sans: "DM+Sans:wght@600",
  serif: "Instrument+Serif:ital@1",
};
const get = (args) => execFileSync("curl", ["-sSf", ...args], { maxBuffer: 1e7 });

fs.mkdirSync(`${__dirname}/public/fonts`, { recursive: true });
for (const [name, family] of Object.entries(FONTS)) {
  const css = get([`https://fonts.googleapis.com/css2?family=${family}`]).toString();
  const url = css.match(/https:\/\/[^)]+\.ttf/)[0];
  fs.writeFileSync(`${__dirname}/public/fonts/${name}.ttf`, get([url]));
  console.log("font", name);
}
