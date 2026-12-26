// Copies Remocn components (and what they depend on) into src/, as `shadcn add` does.
// Usage: node add-remocn.js cursor soft-blur-in
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const seen = new Set();
const packages = new Set();

function add(name) {
  name = name.replace("@remocn/", "");
  if (seen.has(name)) return;
  seen.add(name);
  const item = JSON.parse(execFileSync("curl", ["-sSf", `https://remocn.dev/r/${name}.json`]));
  (item.dependencies || []).forEach((d) => packages.add(d));
  (item.registryDependencies || []).forEach(add);
  for (const file of item.files) {
    const target = path.join(__dirname, "src", file.target || file.path);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.content);
  }
}

process.argv.slice(2).forEach(add);
console.log("added:", [...seen].join(" "), "\nnpm packages:", [...packages].join(" "));
