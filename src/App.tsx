import { useCallback, useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import { DropZoneOverlay } from './components/DropZoneOverlay';
import { FloatingToolbar } from './components/FloatingToolbar';
import {
  MediaContextMenu,
  type ActiveBgRemovalState,
} from './components/MediaContextMenu';
import { SnowCanvas, type SelectionBounds } from './components/SnowCanvas';
import { SnowfallOverlay } from './components/SnowfallOverlay';
import { SpotlightOverlay } from './components/SpotlightOverlay';
import { StartupSplash } from './components/StartupSplash';
import { StatusHud } from './components/StatusHud';
import { useSnowStore } from './store/useSnowStore';
import type { BoardMode, PresetId } from './types/canvas';
import { desktopBridge } from './utils/desktopBridge';
import {
  exportStageToPngDataUrl,
  parseSnowProjectJson,
  saveFullDesktopScreenshot,
  savePngDataUrl,
  saveSnowProject,
} from './utils/exportUtils';
import { decodeGifDataUrl } from './utils/gifDecoder';
import { getRotatedRectBounds } from './utils/geometry';
import { createId } from './utils/id';
import { buildPresetScene, PRESET_CATALOG } from './utils/presets';

const MAX_IMPORT_DIM = 480;
const BOARD_CYCLE: BoardMode[] = ['transparent', 'whiteboard', 'blackboard'];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Dosya okunamadı.'));
    };
    reader.onerror = () => reject(new Error('Dosya okuma hatası.'));
    reader.readAsDataURL(file);
  });
}

function measureImageDataUrl(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 320, height: img.naturalHeight || 240 });
    img.onerror = () => reject(new Error('Görsel boyutları okunamadı.'));
    img.src = dataUrl;
  });
}

function fitWithinMax(w: number, h: number, maxDim = MAX_IMPORT_DIM): { width: number; height: number } {
  if (w <= maxDim && h <= maxDim) return { width: w, height: h };
  const ratio = Math.min(maxDim / w, maxDim / h);
  return {
    width: Math.max(48, Math.round(w * ratio)),
    height: Math.max(48, Math.round(h * ratio)),
  };
}

function clampMediaPosition(
  rawX: number,
  rawY: number,
  width: number,
  height: number,
): { x: number; y: number } {
  const maxX = Math.max(16, window.innerWidth - width - 16);
  const maxY = Math.max(16, window.innerHeight - height - 16);
  return {
    x: Math.max(16, Math.min(maxX, Math.round(rawX))),
    y: Math.max(16, Math.min(maxY, Math.round(rawY))),
  };
}

function hasDraggedFiles(dataTransfer: DataTransfer | null): boolean {
  if (!dataTransfer) return false;
  return Array.from(dataTransfer.types ?? []).includes('Files');
}

export function App() {
  const {
    tool,
    setTool,
    color,
    setColor,
    strokeWidth,
    setStrokeWidth,
    stabilizerEnabled,
    setStabilizerEnabled,
    boardMode,
    setBoardMode,
    spotlightEnabled,
    setSpotlightEnabled,
    activePresetId,
    theme,
    setTheme,
    snowfallEnabled,
    setSnowfallEnabled,
    isClickThrough,
    setIsClickThrough,
    setIsOverlayVisible,
    selection,
    setSelection,
    toasts,
    pushToast,
    dismissToast,
    document: canvasDocument,
    canUndo,
    canRedo,
    beginHistorySnapshot,
    undo,
    redo,
    addStroke,
    addShape,
    updateShape,
    addText,
    updateText,
    addStepStamp,
    updateStepStamp,
    addMediaItem,
    updateMediaItem,
    reorderMediaItem,
    applyPresetItems,
    clearPresetItems,
    deleteSelection,
    clearCanvas,
    loadDocument,
  } = useSnowStore();

  const stageRef = useRef<Konva.Stage | null>(null);
  const transformerLayerRef = useRef<Konva.Layer | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);

  const [selectionBounds, setSelectionBounds] = useState<SelectionBounds | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [bgRemovalState, setBgRemovalState] = useState<ActiveBgRemovalState | null>(null);
  const [unlockedMediaId, setUnlockedMediaId] = useState<string | null>(null);
  const [spotlightRadius, setSpotlightRadius] = useState<number>(150);

  const documentRef = useRef(canvasDocument);
  documentRef.current = canvasDocument;

  const isClickThroughRef = useRef(isClickThrough);
  isClickThroughRef.current = isClickThrough;

  const unlockedMediaIdRef = useRef(unlockedMediaId);
  unlockedMediaIdRef.current = unlockedMediaId;

  const snowfallEnabledRef = useRef(snowfallEnabled);
  snowfallEnabledRef.current = snowfallEnabled;

  const snowfallFromPresetRef = useRef(false);
  const reportUiRectsRef = useRef<() => void>(() => {});

  const bgRemovalActiveRef = useRef(false);
  bgRemovalActiveRef.current = bgRemovalState !== null;

  const clearCanvasRef = useRef(clearCanvas);
  clearCanvasRef.current = clearCanvas;

  const pushToastRef = useRef(pushToast);
  pushToastRef.current = pushToast;

  const enterDrawingMode = useCallback(() => {
    setUnlockedMediaId(null);
    if (!isClickThroughRef.current) return;
    if (desktopBridge.isNative()) {
      void desktopBridge.setClickThrough(false);
    } else {
      setIsClickThrough(false);
    }
  }, [setIsClickThrough]);

  const enterClickThroughMode = useCallback(() => {
    setUnlockedMediaId(null);
    setBoardMode('transparent');
    if (isClickThroughRef.current) return;
    if (desktopBridge.isNative()) {
      void desktopBridge.setClickThrough(true);
    } else {
      setIsClickThrough(true);
      setSelection(null);
    }
  }, [setBoardMode, setIsClickThrough, setSelection]);

  // Stream native Win32 cursor positions to SpotlightOverlay when active in Geçiş Modu
  useEffect(() => {
    desktopBridge.setSpotlightTracking(spotlightEnabled);
  }, [spotlightEnabled]);

  // Clear unlocked media id if that item gets deleted or Drawing Mode opens
  useEffect(() => {
    if (!isClickThrough && unlockedMediaId !== null) {
      setUnlockedMediaId(null);
      return;
    }
    if (
      unlockedMediaId !== null &&
      !canvasDocument.mediaItems.some((m) => m.id === unlockedMediaId)
    ) {
      setUnlockedMediaId(null);
      setSelection(null);
    }
  }, [canvasDocument.mediaItems, isClickThrough, setSelection, unlockedMediaId]);

  // Report rotated media bounding boxes to Rust backend for native double-click detection in Geçiş Modu
  useEffect(() => {
    const rects = canvasDocument.mediaItems.map((m) => {
      const box = getRotatedRectBounds(
        m.x,
        m.y,
        m.width * Math.abs(m.scaleX || 1),
        m.height * Math.abs(m.scaleY || 1),
        m.rotation,
      );
      return {
        id: m.id,
        x: Math.round(box.x),
        y: Math.round(box.y),
        width: Math.round(box.width),
        height: Math.round(box.height),
      };
    });
    desktopBridge.setMediaRects(rects);
  }, [canvasDocument.mediaItems]);

  // Reveal native Tauri window after initial React mount (eliminates white flash)
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      desktopBridge.revealWindow();
    });
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Centralized Rust UI hit-rect reporter & pointer lock (mounted once to prevent mid-drag teardown)
  useEffect(() => {
    if (!desktopBridge.isNative()) return;

    let rafId = 0;
    let pingRafId = 0;
    let lastSignature = '';
    let interactionLocked = false;

    const reportUiRects = () => {
      rafId = 0;
      const els = document.querySelectorAll<HTMLElement>('[data-snow-ui="true"]');
      const rects: Array<{ x: number; y: number; width: number; height: number }> = [];
      for (const el of els) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          rects.push({
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          });
        }
      }

      // Include padded rotated unlocked GIF/photo bounds so user can freely drag & resize it in Geçiş Modu
      const unlockedId = unlockedMediaIdRef.current;
      if (isClickThroughRef.current && unlockedId) {
        const item = documentRef.current.mediaItems.find((m) => m.id === unlockedId);
        if (item) {
          const pad = 44;
          const box = getRotatedRectBounds(
            item.x,
            item.y,
            item.width * Math.abs(item.scaleX || 1),
            item.height * Math.abs(item.scaleY || 1),
            item.rotation,
          );
          rects.push({
            x: Math.round(box.x - pad),
            y: Math.round(box.y - pad),
            width: Math.round(box.width + pad * 2),
            height: Math.round(box.height + pad * 2),
          });
        }
      }

      const sig = JSON.stringify(rects);
      if (sig !== lastSignature) {
        lastSignature = sig;
        desktopBridge.setUiRects(rects);
      }
    };

    const scheduleReport = () => {
      if (rafId === 0) {
        rafId = requestAnimationFrame(reportUiRects);
      }
    };
    reportUiRectsRef.current = scheduleReport;

    const observer = new MutationObserver(scheduleReport);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'data-snow-ui'],
    });

    const handleResize = () => scheduleReport();

    const handleMouseDownCapture = (e: MouseEvent) => {
      const target = e.target;
      const inUi = target instanceof Element && target.closest('[data-snow-ui="true"]');
      const inUnlocked = isClickThroughRef.current && unlockedMediaIdRef.current !== null;
      if (inUi || inUnlocked) {
        if (!interactionLocked) {
          interactionLocked = true;
          desktopBridge.setUiInteractionLock(true);
        }
      }
    };

    const releaseLock = () => {
      if (interactionLocked) {
        interactionLocked = false;
        desktopBridge.setUiInteractionLock(false);
        scheduleReport();
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isClickThroughRef.current || interactionLocked || unlockedMediaIdRef.current) return;
      const target = e.target;
      const overUi = target instanceof Element && target.closest('[data-snow-ui="true"]');
      if (!overUi && pingRafId === 0) {
        pingRafId = requestAnimationFrame(() => {
          pingRafId = 0;
          desktopBridge.pingPointerCheck();
        });
      }
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('mousedown', handleMouseDownCapture, true);
    window.addEventListener('mouseup', releaseLock);
    window.addEventListener('blur', releaseLock);
    window.addEventListener('mousemove', handleMouseMove);
    reportUiRects();

    return () => {
      reportUiRectsRef.current = () => {};
      observer.disconnect();
      if (rafId !== 0) cancelAnimationFrame(rafId);
      if (pingRafId !== 0) cancelAnimationFrame(pingRafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousedown', handleMouseDownCapture, true);
      window.removeEventListener('mouseup', releaseLock);
      window.removeEventListener('blur', releaseLock);
      window.removeEventListener('mousemove', handleMouseMove);
      if (interactionLocked) {
        desktopBridge.setUiInteractionLock(false);
      }
    };
  }, []);

  useEffect(() => {
    reportUiRectsRef.current();
  }, [canvasDocument.mediaItems, isClickThrough, unlockedMediaId]);

  // Block default WebView2 browser context menu outside editable inputs
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener('contextmenu', handleContextMenu);
    return () => window.removeEventListener('contextmenu', handleContextMenu);
  }, []);

  // Sync initial Tauri state & subscribe to global shortcuts / tray / double-click events
  useEffect(() => {
    if (!desktopBridge.isNative()) return;

    desktopBridge
      .getInitialState()
      .then((initial) => {
        setIsClickThrough(initial.isClickThrough);
        setIsOverlayVisible(initial.isOverlayVisible);
      })
      .catch(() => {});

    const unsubMode = desktopBridge.onModeChanged((clickThrough) => {
      setIsClickThrough(clickThrough);
      setUnlockedMediaId(null);
      if (clickThrough) {
        setSelection(null);
        setBoardMode('transparent');
      }
      pushToastRef.current(
        clickThrough
          ? 'Geçiş Modu aktif — tıklamalar arkadaki uygulamalara geçer.'
          : 'Çizim Modu aktif — çıkmak için Esc veya Alt+Tab.',
        'info',
      );
    });

    const unsubVis = desktopBridge.onVisibilityChanged((visible) => {
      setIsOverlayVisible(visible);
      if (!visible) {
        setUnlockedMediaId(null);
      }
    });

    const unsubClear = desktopBridge.onGlobalClearCanvas(() => {
      clearCanvasRef.current();
    });

    const unsubSecond = desktopBridge.onSecondInstancePing(() => {
      pushToastRef.current(
        'SnowScreen zaten çalışıyor — Çizim/Geçiş için Ctrl+Shift+D.',
        'info',
      );
    });

    const unsubDblClick = desktopBridge.onMediaDoubleClicked((mediaId) => {
      if (!isClickThroughRef.current) return;
      const exists = documentRef.current.mediaItems.some((m) => m.id === mediaId);
      if (!exists) return;

      if (unlockedMediaIdRef.current === mediaId) {
        setUnlockedMediaId(null);
        setSelection(null);
        pushToastRef.current('Görsel tekrar geçiş moduna kilitlendi.', 'info');
      } else {
        setUnlockedMediaId(mediaId);
        setSelection({ kind: 'media', id: mediaId });
        pushToastRef.current(
          'Serbest taşıma açıldı — sürükle/boyutlandır, kilitlemek için çift tıkla veya Esc.',
          'success',
        );
      }
    });

    return () => {
      unsubMode();
      unsubVis();
      unsubClear();
      unsubSecond();
      unsubDblClick();
    };
  }, [setBoardMode, setIsClickThrough, setIsOverlayVisible, setSelection]);

  const handleCycleBoardMode = useCallback(() => {
    setBoardMode((prev) => {
      const next = BOARD_CYCLE[(BOARD_CYCLE.indexOf(prev) + 1) % BOARD_CYCLE.length];
      if (next !== 'transparent') {
        enterDrawingMode();
      }
      pushToast(
        next === 'transparent'
          ? 'Tahta modu: Şeffaf Overlay'
          : next === 'whiteboard'
            ? 'Tahta modu: Beyaz Tahta'
            : 'Tahta modu: Kara Tahta',
        'info',
      );
      return next;
    });
  }, [enterDrawingMode, pushToast, setBoardMode]);

  const handleApplyPreset = useCallback(
    (presetId: PresetId) => {
      const scene = buildPresetScene(presetId, window.innerWidth, window.innerHeight);
      const meta = PRESET_CATALOG.find((p) => p.id === presetId);
      applyPresetItems(presetId, {
        mediaItems: scene.mediaItems,
        texts: scene.texts,
      });
      if (scene.enableSnowfall) {
        if (!snowfallEnabledRef.current) {
          snowfallFromPresetRef.current = true;
          setSnowfallEnabled(true);
        }
      } else if (snowfallFromPresetRef.current) {
        snowfallFromPresetRef.current = false;
        setSnowfallEnabled(false);
      }
      pushToast(
        `${meta?.emoji ?? '✨'} ${meta?.name ?? 'Preset'} (${window.innerWidth}×${window.innerHeight}) uygulandı!`,
        'success',
      );
    },
    [applyPresetItems, pushToast, setSnowfallEnabled],
  );

  const handleClearPreset = useCallback(() => {
    clearPresetItems();
    if (snowfallFromPresetRef.current) {
      snowfallFromPresetRef.current = false;
      setSnowfallEnabled(false);
    }
    pushToast('Sahne preseti kaldırıldı.', 'info');
  }, [clearPresetItems, pushToast, setSnowfallEnabled]);

  const importMediaDataUrl = useCallback(
    async (
      entry: { name: string; mimeType: string; dataUrl: string },
      dropPoint?: { x: number; y: number },
      offset = 0,
    ) => {
      const lower = entry.name.toLowerCase();
      const isGif = entry.mimeType === 'image/gif' || lower.endsWith('.gif');

      if (isGif) {
        try {
          const decoded = await decodeGifDataUrl(entry.dataUrl);
          const fitted = fitWithinMax(decoded.width, decoded.height);
          const rawX = dropPoint
            ? dropPoint.x - fitted.width / 2 + offset
            : (window.innerWidth - fitted.width) / 2 + offset;
          const rawY = dropPoint
            ? dropPoint.y - fitted.height / 2 + offset
            : (window.innerHeight - fitted.height) / 2 + offset;
          const { x, y } = clampMediaPosition(rawX, rawY, fitted.width, fitted.height);

          addMediaItem({
            id: createId('gif'),
            kind: 'gif',
            name: entry.name || 'animasyon.gif',
            dataUrl: entry.dataUrl,
            x,
            y,
            width: fitted.width,
            height: fitted.height,
            rotation: 0,
            scaleX: 1,
            scaleY: 1,
            opacity: 1,
            speed: 1,
            isPlaying: true,
          });
          enterDrawingMode();
          pushToast(`GIF eklendi (${decoded.frames.length} kare).`, 'success');
          return;
        } catch (gifErr) {
          console.warn('[SnowScreen] GIF decode failed, falling back to static image:', gifErr);
        }
      }

      const dims = await measureImageDataUrl(entry.dataUrl);
      const fitted = fitWithinMax(dims.width, dims.height);
      const rawX = dropPoint
        ? dropPoint.x - fitted.width / 2 + offset
        : (window.innerWidth - fitted.width) / 2 + offset;
      const rawY = dropPoint
        ? dropPoint.y - fitted.height / 2 + offset
        : (window.innerHeight - fitted.height) / 2 + offset;
      const { x, y } = clampMediaPosition(rawX, rawY, fitted.width, fitted.height);

      addMediaItem({
        id: createId('img'),
        kind: 'image',
        name: entry.name || 'gorsel.png',
        dataUrl: entry.dataUrl,
        x,
        y,
        width: fitted.width,
        height: fitted.height,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
      });
      enterDrawingMode();
      pushToast(
        isGif ? 'GIF sabit görsel olarak eklendi.' : 'Görsel tuvale eklendi.',
        isGif ? 'warning' : 'success',
      );
    },
    [addMediaItem, enterDrawingMode, pushToast],
  );

  const importFiles = useCallback(
    async (files: FileList | File[], dropPoint?: { x: number; y: number }) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      for (let idx = 0; idx < list.length; idx++) {
        const file = list[idx];
        const lower = file.name.toLowerCase();

        if (lower.endsWith('.snow')) {
          try {
            const text = await file.text();
            const doc = parseSnowProjectJson(text);
            loadDocument(doc);
            enterDrawingMode();
          } catch (err) {
            pushToast(
              err instanceof Error ? err.message : 'Proje dosyası yüklenemedi.',
              'error',
            );
          }
          continue;
        }

        const isImage =
          file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lower);

        if (!isImage) {
          pushToast(`Desteklenmeyen dosya: ${file.name}`, 'warning');
          continue;
        }

        try {
          const dataUrl = await readFileAsDataUrl(file);
          await importMediaDataUrl(
            { name: file.name || 'gorsel.png', mimeType: file.type, dataUrl },
            dropPoint,
            idx * 24,
          );
        } catch (err) {
          console.error('[SnowScreen] Media import failed:', err);
          pushToast(
            `Görsel yüklenemedi: ${err instanceof Error ? err.message : 'Hata'}`,
            'error',
          );
        }
      }
    },
    [enterDrawingMode, importMediaDataUrl, loadDocument, pushToast],
  );

  const handlePickMediaFiles = useCallback(async () => {
    if (desktopBridge.isNative()) {
      try {
        const res = await desktopBridge.openMediaFiles();
        if (res.canceled) return;
        if (res.error) {
          pushToast(res.error, 'error');
          return;
        }
        const entries = res.files ?? [];
        for (let idx = 0; idx < entries.length; idx++) {
          try {
            await importMediaDataUrl(entries[idx], undefined, idx * 24);
          } catch (err) {
            pushToast(
              `Görsel yüklenemedi (${entries[idx].name}): ${err instanceof Error ? err.message : 'Hata'}`,
              'error',
            );
          }
        }
        if (res.skipped && res.skipped.length > 0) {
          pushToast(
            `Atlanan dosya (${res.skipped.length}): okunamadı veya 50 MB üstünde.`,
            'warning',
          );
        }
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Dosya seçici açılamadı.',
          'error',
        );
      }
      return;
    }

    fileInputRef.current?.click();
  }, [importMediaDataUrl, pushToast]);

  // Lazy-load heavy @imgly/background-removal WASM module ONLY on user request (0 startup RAM!)
  const handleRemoveBackground = useCallback(
    async (itemId: string) => {
      if (bgRemovalActiveRef.current) {
        pushToast('Zaten devam eden bir arka plan temizleme işlemi var.', 'info');
        return;
      }

      const target = documentRef.current.mediaItems.find(
        (m) => m.id === itemId && m.kind === 'image',
      );
      if (!target || target.kind !== 'image') return;

      bgRemovalActiveRef.current = true;
      setBgRemovalState({ itemId, stage: 'Motor hazırlanıyor', percent: 2 });

      try {
        const { removeImageBackgroundLocal } = await import('./utils/bgRemoval');
        const transparentPng = await removeImageBackgroundLocal(target.dataUrl, (p) => {
          setBgRemovalState({ itemId, stage: p.stage, percent: p.percent });
        });

        const stillExists = documentRef.current.mediaItems.some(
          (m) => m.id === itemId && m.kind === 'image',
        );
        if (!stillExists) {
          pushToast('Görsel işlem sırasında silindiği için güncelleme uygulanmadı.', 'info');
          return;
        }

        updateMediaItem(itemId, { dataUrl: transparentPng, bgRemoved: true }, true);
        pushToast('Arka plan başarıyla temizlendi (Şeffaf PNG)!', 'success');
      } catch (err) {
        console.error('[SnowScreen] Background removal failed:', err);
        pushToast(
          `Arka plan temizlenemedi: ${err instanceof Error ? err.message : 'Bilinmeyen hata'}`,
          'error',
        );
      } finally {
        bgRemovalActiveRef.current = false;
        setBgRemovalState(null);
      }
    },
    [pushToast, updateMediaItem],
  );

  const captureCleanStageDataUrl = useCallback((): string | null => {
    const stage = stageRef.current;
    if (!stage) return null;

    const trLayer = transformerLayerRef.current;
    const wasVisible = trLayer ? trLayer.visible() : false;
    if (trLayer) {
      trLayer.visible(false);
      trLayer.batchDraw();
    }

    const dataUrl = exportStageToPngDataUrl(stage);

    if (trLayer) {
      trLayer.visible(wasVisible);
      trLayer.batchDraw();
    }
    return dataUrl;
  }, []);

  const handleExportTransparentPng = useCallback(async () => {
    try {
      const dataUrl = captureCleanStageDataUrl();
      if (!dataUrl) {
        pushToast('Tuval hazır değil.', 'error');
        return;
      }
      const res = await savePngDataUrl(dataUrl);
      if (!res.canceled) {
        pushToast(res.message, res.ok ? 'success' : 'error');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'PNG dışa aktarılamadı.', 'error');
    }
  }, [captureCleanStageDataUrl, pushToast]);

  const handleExportFullScreenshot = useCallback(async () => {
    try {
      const dataUrl = captureCleanStageDataUrl();
      if (!dataUrl) {
        pushToast('Tuval hazır değil.', 'error');
        return;
      }
      const res = await saveFullDesktopScreenshot(dataUrl);
      if (!res.canceled) {
        pushToast(res.message, res.ok ? 'success' : 'error');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Ekran görüntüsü alınamadı.', 'error');
    }
  }, [captureCleanStageDataUrl, pushToast]);

  const handleSaveProject = useCallback(async () => {
    try {
      const res = await saveSnowProject(documentRef.current);
      if (!res.canceled) {
        pushToast(res.message, res.ok ? 'success' : 'error');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Proje kaydedilemedi.', 'error');
    }
  }, [pushToast]);

  const handleOpenProject = useCallback(async () => {
    if (desktopBridge.isNative()) {
      try {
        const res = await desktopBridge.openProject();
        if (res.canceled) return;
        if (res.error || !res.content) {
          pushToast(res.error ?? 'Proje okunamadı.', 'error');
          return;
        }
        const doc = parseSnowProjectJson(res.content);
        loadDocument(doc);
        enterDrawingMode();
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Geçersiz proje dosyası.', 'error');
      }
      return;
    }

    projectInputRef.current?.click();
  }, [enterDrawingMode, loadDocument, pushToast]);

  // Clipboard paste (Ctrl+V)
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (isClickThrough) return;
      const pastedFiles: File[] = [];
      const items = e.clipboardData?.items;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) pastedFiles.push(file);
          }
        }
      }
      if (pastedFiles.length === 0 && e.clipboardData?.files) {
        for (const file of Array.from(e.clipboardData.files)) {
          if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name)) {
            pastedFiles.push(file);
          }
        }
      }
      if (pastedFiles.length > 0) {
        e.preventDefault();
        void importFiles(pastedFiles);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [importFiles, isClickThrough]);

  // Ctrl + MouseWheel brush thickness adjustment in Drawing Mode
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (isClickThrough || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setStrokeWidth((prev) => Math.max(1, Math.min(36, prev + (e.deltaY < 0 ? 1 : -1))));
    };
    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => window.removeEventListener('wheel', handleWheel);
  }, [isClickThrough, setStrokeWidth]);

  // Local keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;

      const target = e.target as HTMLElement | null;
      const inEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable),
      );
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Prevent accidental WebView2 reload/print/find/zoom wiping drawings or skewing hit-tests
      if (
        e.key === 'F5' ||
        (!inEditable &&
          mod &&
          (key === 'r' ||
            key === 'p' ||
            key === 'f' ||
            key === '=' ||
            key === '+' ||
            key === '-' ||
            key === '0'))
      ) {
        e.preventDefault();
        return;
      }

      // Allow Esc (unlock media / close spotlight) and S (toggle spotlight) in Geçiş Modu when focused
      if (isClickThrough) {
        if (e.key === 'Escape') {
          if (unlockedMediaId) {
            setUnlockedMediaId(null);
            setSelection(null);
          } else if (spotlightEnabled) {
            setSpotlightEnabled(false);
          }
        } else if (!inEditable && !mod && !e.altKey && key === 's') {
          setSpotlightEnabled((v) => !v);
        }
        return;
      }

      if (inEditable) {
        return;
      }

      if (mod && !e.shiftKey && key === 'z') {
        e.preventDefault();
        undo();
        return;
      }
      if ((mod && key === 'y') || (mod && e.shiftKey && key === 'z')) {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && e.shiftKey && key === 'c') {
        e.preventDefault();
        clearCanvas();
        return;
      }
      if (mod && !e.shiftKey && key === 's') {
        e.preventDefault();
        void handleSaveProject();
        return;
      }
      if (mod && !e.shiftKey && key === 'o') {
        e.preventDefault();
        void handleOpenProject();
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selection) {
        e.preventDefault();
        deleteSelection();
        return;
      }

      if (e.key === 'Escape') {
        if (unlockedMediaId) {
          setUnlockedMediaId(null);
          setSelection(null);
        } else if (spotlightEnabled) {
          setSpotlightEnabled(false);
        } else if (selection) {
          setSelection(null);
        } else if (boardMode !== 'transparent') {
          setBoardMode('transparent');
        } else {
          enterClickThroughMode();
        }
        return;
      }

      if (!mod && !e.altKey) {
        if (key === 'v') setTool('select');
        else if (key === 'p') setTool('pen');
        else if (key === 'h') setTool('highlighter');
        else if (key === 'f') setTool('laser');
        else if (key === 'e') setTool('eraser');
        else if (key === 'a') setTool('arrow');
        else if (key === 'r') setTool('rect');
        else if (key === 'o') setTool('circle');
        else if (key === 'l') setTool('line');
        else if (key === 't') setTool('text');
        else if (key === 'n') setTool('step');
        else if (key === 's') setSpotlightEnabled((v) => !v);
        else if (key === 'b') handleCycleBoardMode();
        else if (e.key === '[') setStrokeWidth((w) => Math.max(1, w - 1));
        else if (e.key === ']') setStrokeWidth((w) => Math.min(36, w + 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    boardMode,
    clearCanvas,
    deleteSelection,
    enterClickThroughMode,
    handleCycleBoardMode,
    handleOpenProject,
    handleSaveProject,
    isClickThrough,
    redo,
    selection,
    setBoardMode,
    setSelection,
    setSpotlightEnabled,
    setStrokeWidth,
    setTool,
    spotlightEnabled,
    undo,
    unlockedMediaId,
  ]);

  // Drag & Drop handlers
  const dragDepthRef = useRef(0);
  const resetDragState = useCallback(() => {
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
  }, []);

  useEffect(() => {
    if (isClickThrough) resetDragState();
  }, [isClickThrough, resetDragState]);

  useEffect(() => {
    const handleEscReset = (e: KeyboardEvent) => {
      if (e.key === 'Escape') resetDragState();
    };
    window.addEventListener('blur', resetDragState);
    window.addEventListener('keydown', handleEscReset);
    return () => {
      window.removeEventListener('blur', resetDragState);
      window.removeEventListener('keydown', handleEscReset);
    };
  }, [resetDragState]);

  const handleDragEnter = (e: React.DragEvent) => {
    if (isClickThrough || !hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (isClickThrough || !hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (isClickThrough || !hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDraggingFile(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    if (isClickThrough || !hasDraggedFiles(e.dataTransfer)) {
      resetDragState();
      return;
    }
    e.preventDefault();
    resetDragState();

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void importFiles(e.dataTransfer.files, { x: e.clientX, y: e.clientY });
    }
  };

  const handleToggleClickThrough = () => {
    setUnlockedMediaId(null);
    if (!isClickThroughRef.current) {
      setBoardMode('transparent');
    }
    if (desktopBridge.isNative()) {
      void desktopBridge.toggleClickThrough();
    } else {
      setIsClickThrough((prev) => {
        const next = !prev;
        if (next) {
          setSelection(null);
          setBoardMode('transparent');
        }
        return next;
      });
    }
  };

  const handleToggleVisibility = () => {
    if (desktopBridge.isNative()) {
      void desktopBridge.toggleVisibility();
    } else {
      setIsOverlayVisible((prev) => !prev);
    }
  };

  const isUnlockedInPassThrough =
    isClickThrough &&
    unlockedMediaId !== null &&
    selection?.kind === 'media' &&
    selection.id === unlockedMediaId;

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-transparent"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif"
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            void importFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={projectInputRef}
        type="file"
        accept=".snow,application/json"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) {
            try {
              const doc = parseSnowProjectJson(await file.text());
              loadDocument(doc);
              enterDrawingMode();
            } catch (err) {
              pushToast(
                err instanceof Error ? err.message : 'Proje dosyası geçersiz.',
                'error',
              );
            }
            e.target.value = '';
          }
        }}
      />

      <SnowCanvas
        stageRef={stageRef}
        transformerLayerRef={transformerLayerRef}
        documentData={canvasDocument}
        tool={tool}
        color={color}
        strokeWidth={strokeWidth}
        stabilizerEnabled={stabilizerEnabled}
        boardMode={boardMode}
        isClickThrough={isClickThrough}
        unlockedMediaId={unlockedMediaId}
        selection={selection}
        onSelect={setSelection}
        onUnlockMedia={(id) => {
          setUnlockedMediaId(id);
          if (id === null) setSelection(null);
        }}
        onSelectionBoundsChange={setSelectionBounds}
        onAddStroke={addStroke}
        onAddShape={addShape}
        onUpdateShape={updateShape}
        onAddText={addText}
        onUpdateText={updateText}
        onAddStepStamp={addStepStamp}
        onUpdateStepStamp={updateStepStamp}
        onUpdateMediaItem={updateMediaItem}
      />

      <SnowfallOverlay enabled={snowfallEnabled} />

      <SpotlightOverlay
        enabled={spotlightEnabled}
        radius={spotlightRadius}
        onChangeRadius={setSpotlightRadius}
      />

      <MediaContextMenu
        selection={selection}
        bounds={selectionBounds}
        mediaItems={canvasDocument.mediaItems}
        shapes={canvasDocument.shapes}
        texts={canvasDocument.texts}
        steps={canvasDocument.steps}
        isClickThrough={isClickThrough}
        isUnlockedInPassThrough={isUnlockedInPassThrough}
        bgRemovalState={bgRemovalState}
        onRemoveBackground={handleRemoveBackground}
        onLockUnlockedMedia={() => {
          setUnlockedMediaId(null);
          setSelection(null);
        }}
        onBeginHistorySnapshot={beginHistorySnapshot}
        onUpdateMediaItem={updateMediaItem}
        onUpdateShape={updateShape}
        onUpdateText={updateText}
        onUpdateStepStamp={updateStepStamp}
        onReorderMedia={reorderMediaItem}
        onDelete={deleteSelection}
        onToast={(text, tone) => pushToast(text, tone)}
      />

      <FloatingToolbar
        tool={tool}
        color={color}
        strokeWidth={strokeWidth}
        stabilizerEnabled={stabilizerEnabled}
        boardMode={boardMode}
        spotlightEnabled={spotlightEnabled}
        activePresetId={activePresetId}
        theme={theme}
        snowfallEnabled={snowfallEnabled}
        isClickThrough={isClickThrough}
        canUndo={canUndo}
        canRedo={canRedo}
        onSelectTool={setTool}
        onChangeColor={setColor}
        onChangeStrokeWidth={setStrokeWidth}
        onToggleStabilizer={() => setStabilizerEnabled((v) => !v)}
        onCycleBoardMode={handleCycleBoardMode}
        onToggleSpotlight={() => setSpotlightEnabled((v) => !v)}
        onApplyPreset={handleApplyPreset}
        onClearPreset={handleClearPreset}
        onChangeTheme={setTheme}
        onToggleSnowfall={() => {
          snowfallFromPresetRef.current = false;
          setSnowfallEnabled((v) => !v);
        }}
        onToggleClickThrough={handleToggleClickThrough}
        onToggleVisibility={handleToggleVisibility}
        onUndo={undo}
        onRedo={redo}
        onClearCanvas={clearCanvas}
        onPickMediaFiles={() => void handlePickMediaFiles()}
        onExportTransparentPng={() => void handleExportTransparentPng()}
        onExportFullScreenshot={() => void handleExportFullScreenshot()}
        onSaveProject={() => void handleSaveProject()}
        onOpenProject={() => void handleOpenProject()}
        onQuit={() => desktopBridge.quitApp()}
      />

      <StatusHud
        isClickThrough={isClickThrough}
        unlockedMediaId={unlockedMediaId}
        spotlightEnabled={spotlightEnabled}
        boardMode={boardMode}
        toasts={toasts}
        bgRemovalState={bgRemovalState}
        onUndo={undo}
        onDismissToast={dismissToast}
        onToggleMode={handleToggleClickThrough}
        onLockUnlockedMedia={() => {
          setUnlockedMediaId(null);
          setSelection(null);
        }}
        onDisableSpotlight={() => setSpotlightEnabled(false)}
        onAdjustSpotlightRadius={(delta) =>
          setSpotlightRadius((r) => Math.max(60, Math.min(360, r + delta)))
        }
        onResetBoardMode={() => setBoardMode('transparent')}
      />

      <DropZoneOverlay visible={isDraggingFile} />

      <StartupSplash version="v2.0.2" />
    </div>
  );
}

export default App;
