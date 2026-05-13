const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage } = require("electron");
const pngToIcoModule = require("png-to-ico");
const pngToIco = pngToIcoModule.default || pngToIcoModule;

const isWindows = process.platform === "win32";
const sessionWindows = new Map();
let launcherWindow = null;
let tray = null;
let isQuitting = false;
const launcherAppId = "SealSkin.Desktop.Launcher";

if (isWindows) {
  app.setAppUserModelId("SealSkin.Desktop");
}

function getAssetPath(...segments) {
  return path.join(__dirname, ...segments);
}

function normalizeAppIdPart(value) {
  return (value || "session")
    .toString()
    .replace(/[^a-zA-Z0-9.-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64) || "session";
}

function createWindowIcon(iconDataUrl) {
  if (iconDataUrl && iconDataUrl.startsWith("data:image/")) {
    const image = nativeImage.createFromDataURL(iconDataUrl);
    if (!image.isEmpty()) {
      return image;
    }
  }

  return nativeImage.createFromPath(getAssetPath("icons", "icon128.png"));
}

function createTrayIcon() {
  const trayIcon = nativeImage.createFromPath(getAssetPath("icons", "icon128.png"));
  return trayIcon.resize({ width: 16, height: 16 });
}

async function ensureTaskbarIconPath(icon, fileName) {
  const iconDirectory = path.join(app.getPath("userData"), "taskbar-icons");
  fs.mkdirSync(iconDirectory, { recursive: true });

  const targetPath = path.join(iconDirectory, fileName);
  const pngBuffer = icon.isEmpty()
    ? fs.readFileSync(getAssetPath("icons", "icon128.png"))
    : icon.toPNG();

  const icoBuffer = await pngToIco(pngBuffer);
  fs.writeFileSync(targetPath, icoBuffer);
  return targetPath;
}

async function applyTaskbarIdentity(targetWindow, { appId, icon }) {
  if (!isWindows || !targetWindow || targetWindow.isDestroyed()) {
    return;
  }

  try {
    const iconPath = await ensureTaskbarIconPath(icon, `${normalizeAppIdPart(appId)}.ico`);
    targetWindow.setAppDetails({
      appId,
      appIconPath: iconPath
    });
  } catch (error) {
    console.warn(`Failed to assign Windows taskbar icon for ${appId}:`, error);
    targetWindow.setAppDetails({ appId });
  }
}

function focusWindow(targetWindow) {
  if (!targetWindow || targetWindow.isDestroyed()) {
    return false;
  }

  if (targetWindow.isMinimized()) {
    targetWindow.restore();
  }

  targetWindow.show();
  targetWindow.focus();
  return true;
}

function showLauncherWindow() {
  if (!launcherWindow || launcherWindow.isDestroyed()) {
    return;
  }

  focusWindow(launcherWindow);
}

function hideLauncherWindow() {
  if (!launcherWindow || launcherWindow.isDestroyed()) {
    return;
  }

  launcherWindow.hide();
}

function createTray() {
  if (tray) {
    return;
  }

  tray = new Tray(createTrayIcon());
  tray.setToolTip("SealSkin");
  tray.setContextMenu(Menu.buildFromTemplate([
    {
      label: "Open Launcher",
      click: () => {
        showLauncherWindow();
      }
    },
    {
      type: "separator"
    },
    {
      label: "Quit",
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]));

  tray.on("click", () => {
    showLauncherWindow();
  });
}

async function createLauncherWindow() {
  const launcherIcon = nativeImage.createFromPath(getAssetPath("icons", "icon128.png"));
  launcherWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1120,
    minHeight: 700,
    title: "SealSkin",
    icon: launcherIcon,
    autoHideMenuBar: true,
    backgroundColor: "#111827",
    webPreferences: {
      preload: getAssetPath("preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  launcherWindow.setAspectRatio(16 / 10);

  await applyTaskbarIdentity(launcherWindow, {
    appId: launcherAppId,
    icon: launcherIcon
  });
  launcherWindow.loadFile(getAssetPath("index.html"));
  launcherWindow.on("close", (event) => {
    if (isQuitting) {
      return;
    }

    event.preventDefault();
    hideLauncherWindow();
  });
  launcherWindow.on("closed", () => {
    launcherWindow = null;
  });
}

async function createSessionWindow({ sessionId, url, title, iconDataUrl }) {
  const existingWindow = sessionId ? sessionWindows.get(sessionId) : null;
  if (existingWindow && !existingWindow.isDestroyed()) {
    hideLauncherWindow();
    focusWindow(existingWindow);
    return { id: existingWindow.id, windowId: existingWindow.id };
  }

  const icon = createWindowIcon(iconDataUrl);
  const sessionAppId = `SealSkin.Desktop.Session.${normalizeAppIdPart(sessionId || title || "session")}`;
  const sessionWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 960,
    minHeight: 640,
    title: title || "SealSkin Session",
    icon,
    autoHideMenuBar: true,
    show: false,
    backgroundColor: "#0f172a",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  await applyTaskbarIdentity(sessionWindow, {
    appId: sessionAppId,
    icon
  });
  sessionWindow.once("ready-to-show", () => {
    sessionWindow.show();
  });

  sessionWindow.on("closed", () => {
    if (sessionId) {
      sessionWindows.delete(sessionId);
    }
  });

  sessionWindow.loadURL(url);
  if (icon && !icon.isEmpty()) {
    sessionWindow.setIcon(icon);
  }

  if (sessionId) {
    sessionWindows.set(sessionId, sessionWindow);
  }

  hideLauncherWindow();
  return { id: sessionWindow.id, windowId: sessionWindow.id };
}

const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    focusWindow(launcherWindow);
  });
}

app.whenReady().then(async () => {
  createTray();
  await createLauncherWindow();

  app.on("activate", () => {
    if (!launcherWindow || launcherWindow.isDestroyed()) {
      createLauncherWindow();
      return;
    }

    focusWindow(launcherWindow);
  });
});

app.on("before-quit", () => {
  isQuitting = true;
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin" && isQuitting) {
    app.quit();
  }
});

ipcMain.handle("desktop:create-session-window", async (_event, payload) => {
  return createSessionWindow(payload);
});

ipcMain.handle("desktop:focus-window", async (_event, windowId) => {
  const targetWindow = BrowserWindow.fromId(windowId);
  if (!focusWindow(targetWindow)) {
    throw new Error(`Window ${windowId} could not be focused`);
  }
  hideLauncherWindow();
  return true;
});

ipcMain.handle("desktop:close-window", async (_event, windowId) => {
  const targetWindow = BrowserWindow.fromId(windowId);
  if (!targetWindow || targetWindow.isDestroyed()) {
    return false;
  }

  targetWindow.close();
  return true;
});
