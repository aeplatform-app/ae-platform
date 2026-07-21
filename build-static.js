"use strict";
const fs = require("fs");
const path = require("path");

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      copyRecursive(path.join(src, name), path.join(dest, name));
    }
  } else {
    const dir = path.dirname(dest);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

const root = __dirname;
const publicDir = path.join(root, "public");
const distDir = path.join(root, "dist");
const docsDir = path.join(root, "docs");

if (!fs.existsSync(publicDir)) {
  console.error("public/ missing");
  process.exit(1);
}

copyRecursive(publicDir, distDir);
if (!fs.existsSync(docsDir)) fs.mkdirSync(docsDir, { recursive: true });
copyRecursive(publicDir, docsDir);
console.log("build-static: coming-soon package ready");