import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(scriptDir, "..");
const repoRoot = path.resolve(mobileDir, "..");
const browserExtensionDir = path.join(repoRoot, "browser_extension");
const desktopSrcDir = path.join(repoRoot, "desktop", "src");
const wwwDir = path.join(mobileDir, "www");

async function ensureCleanDir(dirPath) {
  await fs.rm(dirPath, { recursive: true, force: true });
  await fs.mkdir(dirPath, { recursive: true });
}

async function copyDirectory(sourceDir, destinationDir) {
  await fs.mkdir(destinationDir, { recursive: true });
  const entries = await fs.readdir(sourceDir, { withFileTypes: true });

  for (const entry of entries) {
    const sourcePath = path.join(sourceDir, entry.name);
    const destinationPath = path.join(destinationDir, entry.name);

    if (entry.isDirectory()) {
      await copyDirectory(sourcePath, destinationPath);
      continue;
    }

    await fs.copyFile(sourcePath, destinationPath);
  }
}

async function copyFile(sourcePath, destinationName = path.basename(sourcePath)) {
  await fs.copyFile(sourcePath, path.join(wwwDir, destinationName));
}

await ensureCleanDir(wwwDir);

for (const fileName of [
  "index.html",
  "mobile-polyfill.js",
  "mobile-overrides.css",
  "popup.html",
  "popup-phone.html",
  "popup-phone.css",
  "launcher-route.js"
]) {
  await copyFile(path.join(mobileDir, fileName));
}

const extensionEntries = await fs.readdir(browserExtensionDir, { withFileTypes: true });
for (const entry of extensionEntries) {
  if (entry.isDirectory()) {
    if (entry.name === "icons") {
      await copyDirectory(path.join(browserExtensionDir, entry.name), path.join(wwwDir, entry.name));
    }
    continue;
  }

  if (!/\.(js|html|css)$/i.test(entry.name)) {
    continue;
  }

  if (entry.name === "popup.html" || entry.name === "popup.css") {
    continue;
  }

  await copyFile(path.join(browserExtensionDir, entry.name));
}

await copyFile(path.join(desktopSrcDir, "popup.css"), "popup.css");

const desktopPopupHtml = await fs.readFile(path.join(desktopSrcDir, "popup.html"), "utf8");
const tabletPopupHtml = desktopPopupHtml
  .replace("<body>", '<body class="mobile-tablet-launcher desktop-launcher-page">')
  .replace("</head>", '    <script src="launcher-route.js" data-autoroute="true"></script>\n</head>');

await fs.writeFile(path.join(wwwDir, "popup-tablet.html"), tabletPopupHtml);
