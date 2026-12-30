import {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  protocol,
  screen,
  session,
  Tray,
} from 'electron';
import { readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createSnowflakeTrayIcon } from './trayIcon';

interface UiRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const MAX_MEDIA_FILE_BYTES = 50 * 1024 * 1024;
const HIT_TEST_INTERVAL_MS = 25;
const HIT_TEST_PADDING_DIP = 2;
const BLUR_RELEASE_GRACE_MS = 250;
const DIALOG_RELEASE_GRACE_MS = 100;
const CAPTURE_HIDE_DELAY_MS = 200;

const MEDIA_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

// Must be registered before app is ready so packaged dist/ assets get a secure origin
// with full Fetch API & COOP/COEP header support for @imgly/background-removal WASM
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'snowscreen',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

// Enable transparent visuals on Linux compositors
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('enable-transparent-visuals');
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

// Always start in Click-Through mode so SnowScreen never hijacks desktop clicks on launch
let isClickThrough = true;
let isOverlayVisible = true;
let isDialogOpen = false;
let isUiInteractionLocked = false;
let activeDisplayId: number | null = null;
let uiRects: UiRect[] = [];
let lastAppliedIgnoreMouse: boolean | null = null;
let lastDrawModeActivatedAt = 0;
let hitTestTimer: ReturnType<typeof setInterval> | null = null;
let dialogReleaseTimer: ReturnType<typeof setTimeout> | null = null;

function sanitizeUiRects(input: unknown): UiRect[] {
  if (!Array.isArray(input)) return [];
  const next: UiRect[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const x = Number(r.x);
    const y = Number(r.y);
    const width = Number(r.width);
    const height = Number(r.height);
    if (
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Number.isFinite(width) &&
      Number.isFinite(height) &&
      width > 0 &&
      height > 0
    ) {
      next.push({ x, y, width, height });
    }
  }
  return next;
}

function getActiveDisplay(): Electron.Display {
  const displays = screen.getAllDisplays();
  if (activeDisplayId !== null) {
    const matched = displays.find((d) => d.id === activeDisplayId);
    if (matched) return matched;
  }
  const primary = screen.getPrimaryDisplay();
  activeDisplayId = primary.id;
  return primary;
}

function getOverlayBounds(): Electron.Rectangle {
  return getActiveDisplay().bounds;
}

function applyOverlayBounds(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const bounds = getOverlayBounds();
  // On Windows, setBounds is silently ignored/clamped when resizable is false
  const wasResizable = mainWindow.isResizable();
  if (!wasResizable) {
    mainWindow.setResizable(true);
  }
  mainWindow.setBounds(bounds);
  if (!wasResizable) {
    mainWindow.setResizable(false);
  }
}

function isCursorOverUi(): boolean {
  if (isUiInteractionLocked) return true;
  if (!mainWindow || mainWindow.isDestroyed() || uiRects.length === 0) return false;

  try {
    const cursor = screen.getCursorScreenPoint();
    const bounds = mainWindow.getBounds();
    const cx = cursor.x - bounds.x;
    const cy = cursor.y - bounds.y;

    for (const r of uiRects) {
      if (
        cx >= r.x - HIT_TEST_PADDING_DIP &&
        cx <= r.x + r.width + HIT_TEST_PADDING_DIP &&
        cy >= r.y - HIT_TEST_PADDING_DIP &&
        cy <= r.y + r.height + HIT_TEST_PADDING_DIP
      ) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function applyIgnoreMouseEvents(ignore: boolean): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (lastAppliedIgnoreMouse === ignore) return;
  lastAppliedIgnoreMouse = ignore;
  // Intentionally omit `{ forward: true }` to avoid Windows cursor flicker,
  // elevated-window deadlocks, and cross-window drag jitter.
  mainWindow.setIgnoreMouseEvents(ignore);
}

/**
 * Synchronizes Electron mouse passthrough state.
 * In Click-Through mode, mouse events pass straight to underlying windows
 * unless the OS cursor is physically inside one of the active UI panel rects
 * (or locked during an active toolbar drag / slider scrub).
 */
function syncMouseEvents(): void {
  if (!mainWindow || mainWindow.isDestroyed() || !isOverlayVisible) return;

  if (!isClickThrough || isDialogOpen) {
    applyIgnoreMouseEvents(false);
    return;
  }

  applyIgnoreMouseEvents(!isCursorOverUi());
}

function stopHitTestTimer(): void {
  if (hitTestTimer) {
    clearInterval(hitTestTimer);
    hitTestTimer = null;
  }
}

function ensureHitTestTimer(): void {
  if (!isClickThrough || !isOverlayVisible || isDialogOpen) {
    stopHitTestTimer();
    return;
  }
  if (!hitTestTimer) {
    hitTestTimer = setInterval(() => {
      syncMouseEvents();
    }, HIT_TEST_INTERVAL_MS);
  }
}

function clearDialogReleaseTimer(): void {
  if (dialogReleaseTimer) {
    clearTimeout(dialogReleaseTimer);
    dialogReleaseTimer = null;
  }
}

function beginDialogState(): void {
  clearDialogReleaseTimer();
  isDialogOpen = true;
  isUiInteractionLocked = false;
  stopHitTestTimer();
  if (mainWindow && !mainWindow.isDestroyed()) {
    lastAppliedIgnoreMouse = null;
    applyIgnoreMouseEvents(false);
    mainWindow.setAlwaysOnTop(false);
  }
}

function endDialogState(): void {
  if (mainWindow && !mainWindow.isDestroyed() && isOverlayVisible) {
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
  }
  clearDialogReleaseTimer();
  // Short grace delay absorbs trailing OS blur emitted when native dialogs close
  dialogReleaseTimer = setTimeout(() => {
    dialogReleaseTimer = null;
    isDialogOpen = false;
    lastAppliedIgnoreMouse = null;
    syncMouseEvents();
    ensureHitTestTimer();
  }, DIALOG_RELEASE_GRACE_MS);
}

function updateTrayMenu(): void {
  if (!tray || tray.isDestroyed()) return;

  tray.setImage(createSnowflakeTrayIcon(!isClickThrough && isOverlayVisible));
  tray.setToolTip(
    `SnowScreen — ${isOverlayVisible ? (isClickThrough ? 'Geçiş Modu' : 'Çizim Modu') : 'Gizli'}`,
  );

  const displays = screen.getAllDisplays();
  const primaryId = screen.getPrimaryDisplay().id;
  const activeId = getActiveDisplay().id;

  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: isOverlayVisible
        ? `Durum: ${isClickThrough ? 'Geçiş Modu (Click-Through)' : 'Çizim Modu (Aktif)'}`
        : 'Durum: Gizli',
      enabled: false,
    },
    { type: 'separator' },
    {
      label: isOverlayVisible ? 'Overlay Gizle (Ctrl+Shift+H)' : 'Overlay Göster (Ctrl+Shift+H)',
      click: () => toggleOverlayVisibility(),
    },
    {
      label: isClickThrough
        ? 'Çizim Moduna Geç (Ctrl+Shift+D)'
        : 'Geçiş Moduna Geç (Ctrl+Shift+D)',
      click: () => {
        if (!isOverlayVisible) {
          toggleOverlayVisibility();
        }
        setClickThroughMode(!isClickThrough);
      },
    },
    {
      label: 'Tuvali Temizle (Ctrl+Shift+Backspace)',
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('global-clear-canvas');
        }
      },
    },
  ];

  if (displays.length > 1) {
    template.push({
      label: 'Monitör',
      submenu: displays.map((display, index) => ({
        label: `Ekran ${index + 1} (${display.bounds.width}×${display.bounds.height})${display.id === primaryId ? ' — Ana' : ''}`,
        type: 'radio' as const,
        checked: display.id === activeId,
        click: () => {
          activeDisplayId = display.id;
          applyOverlayBounds();
          lastAppliedIgnoreMouse = null;
          syncMouseEvents();
          updateTrayMenu();
        },
      })),
    });
  }

  template.push(
    { type: 'separator' },
    {
      label: 'Çıkış',
      click: () => app.quit(),
    },
  );

  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function setClickThroughMode(enabled: boolean): boolean {
  isClickThrough = enabled;
  lastAppliedIgnoreMouse = null;

  if (enabled) {
    isUiInteractionLocked = false;
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isFocused()) {
        mainWindow.blur();
      }
    }
    syncMouseEvents();
    ensureHitTestTimer();
  } else {
    stopHitTestTimer();
    lastDrawModeActivatedAt = Date.now();
    if (mainWindow && !mainWindow.isDestroyed() && isOverlayVisible) {
      applyIgnoreMouseEvents(false);
      mainWindow.show();
      mainWindow.focus();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
    }
  }

  updateTrayMenu();

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('mode-changed', isClickThrough);
  }
  return isClickThrough;
}

function toggleOverlayVisibility(): boolean {
  if (!mainWindow || mainWindow.isDestroyed()) return false;

  isOverlayVisible = !isOverlayVisible;
  lastAppliedIgnoreMouse = null;

  if (isOverlayVisible) {
    if (isClickThrough) {
      mainWindow.showInactive();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
      syncMouseEvents();
      ensureHitTestTimer();
    } else {
      lastDrawModeActivatedAt = Date.now();
      stopHitTestTimer();
      applyIgnoreMouseEvents(false);
      mainWindow.show();
      mainWindow.focus();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
    }
  } else {
    stopHitTestTimer();
    isUiInteractionLocked = false;
    mainWindow.hide();
  }

  updateTrayMenu();
  mainWindow.webContents.send('visibility-changed', isOverlayVisible);
  return isOverlayVisible;
}

function createMainWindow(): void {
  const bounds = getOverlayBounds();

  mainWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    show: false,
    transparent: true,
    frame: false,
    thickFrame: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    autoHideMenuBar: true,
    backgroundColor: '#00000000',
    title: 'SnowScreen',
    icon: createSnowflakeTrayIcon(false),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  applyOverlayBounds();

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    lastAppliedIgnoreMouse = null;
    if (isOverlayVisible) {
      if (isClickThrough) {
        syncMouseEvents();
        mainWindow.showInactive();
        ensureHitTestTimer();
      } else {
        lastDrawModeActivatedAt = Date.now();
        applyIgnoreMouseEvents(false);
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });

  // Automatically release Drawing Mode when user Alt+Tabs, presses Win key, or switches apps
  mainWindow.on('blur', () => {
    if (
      !isClickThrough &&
      !isDialogOpen &&
      isOverlayVisible &&
      Date.now() - lastDrawModeActivatedAt > BLUR_RELEASE_GRACE_MS
    ) {
      setClickThroughMode(true);
    }
  });

  mainWindow.on('closed', () => {
    stopHitTestTimer();
    clearDialogReleaseTimer();
    mainWindow = null;
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadURL('snowscreen://app/index.html');
  }
}

function handleDisplaysChanged(): void {
  applyOverlayBounds();
  lastAppliedIgnoreMouse = null;
  syncMouseEvents();
  updateTrayMenu();
}

function createSystemTray(): void {
  tray = new Tray(createSnowflakeTrayIcon(false));
  tray.on('click', () => {
    toggleOverlayVisibility();
  });
  updateTrayMenu();
}

function registerGlobalShortcuts(): void {
  const bindings: Array<{ accelerator: string; action: () => void }> = [
    {
      // Toggle Drawing Mode <-> Click-Through Mode
      accelerator: 'CommandOrControl+Shift+D',
      action: () => {
        if (!isOverlayVisible) {
          toggleOverlayVisibility();
        }
        setClickThroughMode(!isClickThrough);
      },
    },
    {
      // Hide / Show entire overlay
      accelerator: 'CommandOrControl+Shift+H',
      action: () => {
        toggleOverlayVisibility();
      },
    },
    {
      // Clear canvas (does not hijack system-wide Ctrl+Shift+C copy/devtools shortcut)
      accelerator: 'CommandOrControl+Shift+Backspace',
      action: () => {
        if (isOverlayVisible && mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('global-clear-canvas');
        }
      },
    },
  ];

  for (const { accelerator, action } of bindings) {
    const ok = globalShortcut.register(accelerator, action);
    if (!ok) {
      console.warn(`[SnowScreen] Global shortcut could not be registered: ${accelerator}`);
    }
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('get-initial-state', () => ({
    isClickThrough,
    isOverlayVisible,
    platform: process.platform,
    bounds: getOverlayBounds(),
  }));

  ipcMain.handle('set-click-through', (_event, enabled: boolean) => {
    return setClickThroughMode(Boolean(enabled));
  });

  ipcMain.handle('toggle-click-through', () => {
    return setClickThroughMode(!isClickThrough);
  });

  ipcMain.handle('toggle-visibility', () => {
    return toggleOverlayVisibility();
  });

  ipcMain.on('ui-rects-changed', (_event, rects: unknown) => {
    uiRects = sanitizeUiRects(rects);
    syncMouseEvents();
  });

  ipcMain.on('ui-interaction-lock', (_event, locked: boolean) => {
    isUiInteractionLocked = Boolean(locked);
    syncMouseEvents();
  });

  ipcMain.on('ui-pointer-ping', () => {
    syncMouseEvents();
  });

  ipcMain.on('quit-app', () => {
    app.quit();
  });

  ipcMain.handle('open-media-files', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { canceled: true, error: 'Pencere bulunamadı.' };
    }

    beginDialogState();
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'SnowScreen — Görsel veya GIF Ekle',
        properties: ['openFile', 'multiSelections'],
        filters: [
          {
            name: 'Görseller ve GIF',
            extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'],
          },
        ],
      });

      if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true };
      }

      const files: Array<{ name: string; mimeType: string; dataUrl: string }> = [];
      const skipped: string[] = [];

      for (const filePath of result.filePaths) {
        const name = path.basename(filePath);
        try {
          const info = await stat(filePath);
          if (info.size > MAX_MEDIA_FILE_BYTES) {
            skipped.push(name);
            continue;
          }
          const ext = path.extname(filePath).toLowerCase();
          const mimeType = MEDIA_MIME_BY_EXT[ext] ?? 'image/png';
          const buffer = await readFile(filePath);
          files.push({
            name,
            mimeType,
            dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`,
          });
        } catch {
          skipped.push(name);
        }
      }

      if (files.length === 0 && skipped.length > 0) {
        return {
          canceled: false,
          files: [],
          skipped,
          error: 'Seçilen dosyalar okunamadı veya 50 MB sınırını aşıyor.',
        };
      }

      return { canceled: false, files, skipped };
    } catch (err) {
      return {
        canceled: false,
        error: err instanceof Error ? err.message : 'Medya dosyaları açılamadı.',
      };
    } finally {
      endDialogState();
    }
  });

  ipcMain.handle(
    'save-file',
    async (
      _event,
      payload: {
        defaultFileName: string;
        filters: Array<{ name: string; extensions: string[] }>;
        content: string;
        encoding: 'base64-data-url' | 'utf8';
      },
    ) => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        return { canceled: true, error: 'Pencere bulunamadı.' };
      }

      beginDialogState();
      try {
        const result = await dialog.showSaveDialog(mainWindow, {
          title: 'SnowScreen — Kaydet',
          defaultPath: payload.defaultFileName,
          filters: payload.filters,
        });

        if (result.canceled || !result.filePath) {
          return { canceled: true };
        }

        if (payload.encoding === 'base64-data-url') {
          const base64Data = payload.content.replace(/^data:[^;]+;base64,/, '');
          await writeFile(result.filePath, Buffer.from(base64Data, 'base64'));
        } else {
          await writeFile(result.filePath, payload.content, 'utf8');
        }

        return { canceled: false, filePath: result.filePath };
      } catch (err) {
        return {
          canceled: false,
          error: err instanceof Error ? err.message : 'Dosya kaydedilemedi.',
        };
      } finally {
        endDialogState();
      }
    },
  );

  ipcMain.handle('open-project', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { canceled: true, error: 'Pencere bulunamadı.' };
    }

    beginDialogState();
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'SnowScreen — Proje Aç (.snow)',
        properties: ['openFile'],
        filters: [{ name: 'SnowScreen Projesi', extensions: ['snow', 'json'] }],
      });

      if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true };
      }

      const filePath = result.filePaths[0];
      const content = await readFile(filePath, 'utf8');
      return { canceled: false, filePath, content };
    } catch (err) {
      return {
        canceled: false,
        error: err instanceof Error ? err.message : 'Proje açılamadı.',
      };
    } finally {
      endDialogState();
    }
  });

  ipcMain.handle('capture-desktop', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { ok: false, error: 'Pencere bulunamadı.' };
    }

    const display = getActiveDisplay();
    const { width, height } = display.bounds;
    const scale = display.scaleFactor || 1;
    const wasVisible = isOverlayVisible && mainWindow.isVisible();

    stopHitTestTimer();
    try {
      // Briefly hide the overlay so desktopCapturer captures only the real desktop underneath
      if (wasVisible) {
        mainWindow.hide();
        await new Promise((resolve) => setTimeout(resolve, CAPTURE_HIDE_DELAY_MS));
      }

      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: {
          width: Math.round(width * scale),
          height: Math.round(height * scale),
        },
      });

      const targetSource =
        sources.find((s) => s.display_id === String(display.id)) ?? sources[0];

      if (!targetSource) {
        return { ok: false, error: 'Masaüstü kaynağı yakalanamadı.' };
      }

      const pngBuffer = targetSource.thumbnail.toPNG();
      return {
        ok: true,
        dataUrl: `data:image/png;base64,${pngBuffer.toString('base64')}`,
        width,
        height,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Ekran görüntüsü alınamadı.',
      };
    } finally {
      if (wasVisible && isOverlayVisible && mainWindow && !mainWindow.isDestroyed()) {
        lastAppliedIgnoreMouse = null;
        if (isClickThrough) {
          syncMouseEvents();
          mainWindow.showInactive();
          mainWindow.setAlwaysOnTop(true, 'screen-saver');
          ensureHitTestTimer();
        } else {
          lastDrawModeActivatedAt = Date.now();
          applyIgnoreMouseEvents(false);
          mainWindow.show();
          mainWindow.focus();
          mainWindow.setAlwaysOnTop(true, 'screen-saver');
        }
      } else {
        ensureHitTestTimer();
      }
    }
  });
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function registerAppProtocol(): void {
  const distDir = path.resolve(__dirname, '../dist');

  protocol.handle('snowscreen', async (request) => {
    try {
      const url = new URL(request.url);
      let reqPath = decodeURIComponent(url.pathname);
      if (reqPath === '/' || reqPath === '') {
        reqPath = '/index.html';
      }

      const resolvedPath = path.resolve(distDir, reqPath.replace(/^\/+/, ''));
      if (resolvedPath !== distDir && !resolvedPath.startsWith(distDir + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }

      const data = await readFile(resolvedPath);
      const ext = path.extname(resolvedPath).toLowerCase();
      const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';

      return new Response(new Uint8Array(data), {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'credentialless',
        },
      });
    } catch {
      return new Response('Not Found', { status: 404 });
    }
  });
}

// Ensure single instance of SnowScreen — do not register ready/window handlers in secondary instances
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.whenReady().then(() => {
    // Disable default application menu so pressing Alt never triggers a hidden menu bar
    Menu.setApplicationMenu(null);

    registerAppProtocol();

    // Apply COOP/COEP headers ONLY to local app origins so external CDN fetches (e.g. ONNX model) aren't altered
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      const isAppOrigin =
        details.url.startsWith('snowscreen://') ||
        details.url.startsWith('http://localhost:');

      if (!isAppOrigin) {
        callback({});
        return;
      }

      const responseHeaders: Record<string, string | string[]> = {};
      if (details.responseHeaders) {
        for (const [key, value] of Object.entries(details.responseHeaders)) {
          const lower = key.toLowerCase();
          if (
            lower === 'cross-origin-opener-policy' ||
            lower === 'cross-origin-embedder-policy'
          ) {
            continue;
          }
          responseHeaders[key] = value;
        }
      }

      responseHeaders['Cross-Origin-Opener-Policy'] = ['same-origin'];
      responseHeaders['Cross-Origin-Embedder-Policy'] = ['credentialless'];
      callback({ responseHeaders });
    });

    registerIpcHandlers();
    createMainWindow();
    createSystemTray();
    registerGlobalShortcuts();

    screen.on('display-metrics-changed', handleDisplaysChanged);
    screen.on('display-added', handleDisplaysChanged);
    screen.on('display-removed', handleDisplaysChanged);
  });

  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (!isOverlayVisible) {
        toggleOverlayVisibility();
      } else {
        lastAppliedIgnoreMouse = null;
        syncMouseEvents();
        ensureHitTestTimer();
      }
      mainWindow.webContents.send('second-instance-ping');
    }
  });

  app.on('will-quit', () => {
    stopHitTestTimer();
    clearDialogReleaseTimer();
    globalShortcut.unregisterAll();
    if (tray && !tray.isDestroyed()) {
      tray.destroy();
      tray = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
