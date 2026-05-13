import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const desktopDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(desktopDir, "..");
const browserExtensionDir = path.join(repoRoot, "browser_extension");
const srcDir = path.join(desktopDir, "src");
const appDir = path.join(desktopDir, "app");

async function recreateDirectory(dirPath) {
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

async function copySourceFile(fileName) {
  await fs.copyFile(path.join(srcDir, fileName), path.join(appDir, fileName));
}

await recreateDirectory(appDir);
await copyDirectory(browserExtensionDir, appDir);

for (const fileName of ["main.js", "preload.js", "index.html", "mobile-polyfill.js", "popup.html", "popup.css"]) {
  await copySourceFile(fileName);
}
