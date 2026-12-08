import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const serviceWorker = fs.readFileSync(path.join(root, "sw.js"), "utf8");

const coreMatch = serviceWorker.match(/const\s+CORE\s*=\s*\[([\s\S]*?)\];/);
if (!coreMatch) {
  throw new Error("Unable to find the Service Worker CORE precache list in sw.js.");
}

const cachedUrls = new Set(
  [...coreMatch[1].matchAll(/["']([^"'\n]+)["']/g)].map((match) => match[1])
);

const localReferences = [
  ...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g)
]
  .map((match) => match[1])
  .filter((url) => url.startsWith("./") || url.startsWith("data/"));

const missing = [...new Set(localReferences)].filter((url) => !cachedUrls.has(url));

if (missing.length > 0) {
  console.error("Local index.html assets missing from the exact Service Worker precache URLs:");
  for (const url of missing) console.error(" - " + url);
  process.exitCode = 1;
} else {
  console.log(
    "Service Worker precache check passed: " +
      new Set(localReferences).size +
      " unique local index.html asset URLs match exactly."
  );
}
