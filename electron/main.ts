import {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  screen,
  session,
  Tray,
} from 'electron';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createSnowflakeTrayIcon } from './trayIcon';

// Enable transparent visuals on Linux compositors
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('enable-transparent-visuals');
}

// Ensure single instance of SnowScreen
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

let isClickThrough = false;
let isOverlayVisible = true;
let isPointerOverUI = false;
let isDialogOpen = false;

function getOverlayBounds(): Electron.Rectangle {
  return screen.getPrimaryDisplay().bounds;
}

/**
 * Synchronizes Electron mouse passthrough state.
 * In Click-Through mode, mouse events pass to underlying windows EXCEPT when
 * the pointer hovers over interactive UI (floating toolbar, popovers, etc.).
 */
function syncMouseEvents(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  if (!isClickThrough || isPointerOverUI || isDialogOpen) {
    mainWindow.setIgnoreMouseEvents(false);
  } else {
    mainWindow.setIgnoreMouseEvents(true, { forward: true });
  }
}

function updateTrayMenu(): void {
  if (!tray) return;

  tray.setImage(createSnowflakeTrayIcon(!isClickThrough && isOverlayVisible));
  tray.setToolTip(
    `SnowScreen — ${isOverlayVisible ? (isClickThrough ? 'Geçiş Modu' : 'Çizim Modu') : 'Gizli'}`,
  );

  const contextMenu = Menu.buildFromTemplate([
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
      click: () => setClickThroughMode(!isClickThrough),
    },
    {
      label: 'Tuvali Temizle (Ctrl+Shift+C)',
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('global-clear-canvas');
        }
      },
    },
    { type: 'separator' },
    {
      label: 'Çıkış',
      click: () => app.quit(),
    },
  ]);

  tray.setContextMenu(contextMenu);
}

function setClickThroughMode(enabled: boolean): boolean {
  isClickThrough = enabled;
  if (!enabled) {
    isPointerOverUI = false;
  }
  syncMouseEvents();
  updateTrayMenu();

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('mode-changed', isClickThrough);
  }
  return isClickThrough;
}

function toggleOverlayVisibility(): boolean {
  if (!mainWindow || mainWindow.isDestroyed()) return false;

  isOverlayVisible = !isOverlayVisible;
  if (isOverlayVisible) {
    if (isClickThrough) {
      mainWindow.showInactive();
    } else {
      mainWindow.show();
    }
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
    syncMouseEvents();
  } else {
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
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    fullscreenable: false,
    backgroundColor: '#00000000',
    title: 'SnowScreen',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Keep overlay above taskbar and fullscreen windows across platforms
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setBounds(bounds);

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  screen.on('display-metrics-changed', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBounds(getOverlayBounds());
    }
  });
}

function createSystemTray(): void {
  tray = new Tray(createSnowflakeTrayIcon(true));
  tray.on('click', () => {
    toggleOverlayVisibility();
  });
  updateTrayMenu();
}

function registerGlobalShortcuts(): void {
  // Toggle Drawing Mode <-> Click-Through Mode
  globalShortcut.register('CommandOrControl+Shift+D', () => {
    if (!isOverlayVisible) {
      toggleOverlayVisibility();
    }
    setClickThroughMode(!isClickThrough);
  });

  // Hide / Show entire overlay
  globalShortcut.register('CommandOrControl+Shift+H', () => {
    toggleOverlayVisibility();
  });

  // Clear canvas (undoable in renderer)
  globalShortcut.register('CommandOrControl+Shift+C', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('global-clear-canvas');
    }
  });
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

  ipcMain.on('ui-hover-changed', (_event, hovering: boolean) => {
    isPointerOverUI = Boolean(hovering);
    syncMouseEvents();
  });

  ipcMain.on('quit-app', () => {
    app.quit();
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

      isDialogOpen = true;
      syncMouseEvents();
      try {
        mainWindow.setAlwaysOnTop(false);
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
        isDialogOpen = false;
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.setAlwaysOnTop(true, 'screen-saver');
        }
        syncMouseEvents();
      }
    },
  );

  ipcMain.handle('open-project', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { canceled: true, error: 'Pencere bulunamadı.' };
    }

    isDialogOpen = true;
    syncMouseEvents();
    try {
      mainWindow.setAlwaysOnTop(false);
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
      isDialogOpen = false;
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.setAlwaysOnTop(true, 'screen-saver');
      }
      syncMouseEvents();
    }
  });

  ipcMain.handle('capture-desktop', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { ok: false, error: 'Pencere bulunamadı.' };
    }

    const display = screen.getPrimaryDisplay();
    const { width, height } = display.bounds;
    const scale = display.scaleFactor || 1;
    const wasVisible = mainWindow.isVisible();

    try {
      // Briefly hide the overlay so desktopCapturer captures only the real desktop underneath
      if (wasVisible) {
        mainWindow.hide();
        await new Promise((resolve) => setTimeout(resolve, 140));
      }

      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: {
          width: Math.round(width * scale),
          height: Math.round(height * scale),
        },
      });

      const primarySource =
        sources.find((s) => s.display_id === String(display.id)) ?? sources[0];

      if (!primarySource) {
        return { ok: false, error: 'Masaüstü kaynağı yakalanamadı.' };
      }

      const pngBuffer = primarySource.thumbnail.toPNG();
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
      if (wasVisible && mainWindow && !mainWindow.isDestroyed()) {
        if (isClickThrough) {
          mainWindow.showInactive();
        } else {
          mainWindow.show();
        }
        mainWindow.setAlwaysOnTop(true, 'screen-saver');
        syncMouseEvents();
      }
    }
  });
}

app.whenReady().then(() => {
  // Support WASM/SharedArrayBuffer headers for @imgly/background-removal
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Cross-Origin-Opener-Policy': ['same-origin'],
        'Cross-Origin-Embedder-Policy': ['credentialless'],
      },
    });
  });

  registerIpcHandlers();
  createMainWindow();
  createSystemTray();
  registerGlobalShortcuts();
});

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (!isOverlayVisible) {
      toggleOverlayVisibility();
    }
    mainWindow.focus();
  }
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
