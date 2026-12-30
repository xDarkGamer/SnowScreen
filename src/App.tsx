import { useCallback, useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import { DropZoneOverlay } from './components/DropZoneOverlay';
import { FloatingToolbar } from './components/FloatingToolbar';
import { MediaContextMenu } from './components/MediaContextMenu';
import { SnowCanvas, type SelectionBounds } from './components/SnowCanvas';
import { SnowfallOverlay } from './components/SnowfallOverlay';
import { StatusHud } from './components/StatusHud';
import { useSnowStore } from './store/useSnowStore';
import {
  exportStageToPngDataUrl,
  parseSnowProjectJson,
  saveFullDesktopScreenshot,
  savePngDataUrl,
  saveSnowProject,
} from './utils/exportUtils';
import { decodeGifDataUrl } from './utils/gifDecoder';
import { createId } from './utils/id';

const MAX_IMPORT_DIM = 480;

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

export function App() {
  const store = useSnowStore();
  const stageRef = useRef<Konva.Stage | null>(null);
  const transformerLayerRef = useRef<Konva.Layer | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);

  const [selectionBounds, setSelectionBounds] = useState<SelectionBounds | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Track pointer hovering over interactive UI panels so Click-Through mode
  // transparently recaptures clicks when moving onto the toolbar or popovers
  const hoverCountRef = useRef(0);
  const handleUiHoverChange = useCallback((hovering: boolean) => {
    hoverCountRef.current = Math.max(0, hoverCountRef.current + (hovering ? 1 : -1));
    window.snowAPI?.setUiHover(hoverCountRef.current > 0);
  }, []);

  const clearCanvasRef = useRef(store.clearCanvas);
  clearCanvasRef.current = store.clearCanvas;

  const pushToastRef = useRef(store.pushToast);
  pushToastRef.current = store.pushToast;

  // Sync initial Electron state & subscribe once to global shortcut / tray events
  useEffect(() => {
    const api = window.snowAPI;
    if (!api) return;

    api.getInitialState().then((initial) => {
      store.setIsClickThrough(initial.isClickThrough);
      store.setIsOverlayVisible(initial.isOverlayVisible);
    });

    const unsubMode = api.onModeChanged((clickThrough) => {
      store.setIsClickThrough(clickThrough);
      if (clickThrough) {
        store.setSelection(null);
      }
      pushToastRef.current(
        clickThrough
          ? 'Geçiş Modu aktif — tıklamalar arkadaki uygulamalara geçer.'
          : 'Çizim Modu aktif — tuval etkileşime hazır.',
        'info',
      );
    });

    const unsubVis = api.onVisibilityChanged((visible) => {
      store.setIsOverlayVisible(visible);
    });

    const unsubClear = api.onGlobalClearCanvas(() => {
      clearCanvasRef.current();
    });

    return () => {
      unsubMode();
      unsubVis();
      unsubClear();
    };
    // Subscribe strictly once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const importFiles = useCallback(
    async (files: FileList | File[], dropPoint?: { x: number; y: number }) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      for (let idx = 0; idx < list.length; idx++) {
        const file = list[idx];
        const lower = file.name.toLowerCase();

        // Support dropping a .snow project file directly onto the canvas
        if (lower.endsWith('.snow')) {
          try {
            const text = await file.text();
            const doc = parseSnowProjectJson(text);
            store.loadDocument(doc);
          } catch (err) {
            store.pushToast(
              err instanceof Error ? err.message : 'Proje dosyası yüklenemedi.',
              'error',
            );
          }
          continue;
        }

        const isGif = file.type === 'image/gif' || lower.endsWith('.gif');
        const isImage =
          file.type.startsWith('image/') ||
          /\.(png|jpe?g|webp|gif)$/i.test(lower);

        if (!isImage) {
          store.pushToast(`Desteklenmeyen dosya: ${file.name}`, 'warning');
          continue;
        }

        try {
          const dataUrl = await readFileAsDataUrl(file);
          const offset = idx * 24;

          if (isGif) {
            const decoded = await decodeGifDataUrl(dataUrl);
            const fitted = fitWithinMax(decoded.width, decoded.height);
            const x = dropPoint
              ? Math.max(20, dropPoint.x - fitted.width / 2 + offset)
              : Math.round((window.innerWidth - fitted.width) / 2 + offset);
            const y = dropPoint
              ? Math.max(20, dropPoint.y - fitted.height / 2 + offset)
              : Math.round((window.innerHeight - fitted.height) / 2 + offset);

            store.addMediaItem({
              id: createId('gif'),
              kind: 'gif',
              name: file.name || 'animasyon.gif',
              dataUrl,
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
            store.pushToast(`GIF eklendi (${decoded.frames.length} kare).`, 'success');
          } else {
            const dims = await measureImageDataUrl(dataUrl);
            const fitted = fitWithinMax(dims.width, dims.height);
            const x = dropPoint
              ? Math.max(20, dropPoint.x - fitted.width / 2 + offset)
              : Math.round((window.innerWidth - fitted.width) / 2 + offset);
            const y = dropPoint
              ? Math.max(20, dropPoint.y - fitted.height / 2 + offset)
              : Math.round((window.innerHeight - fitted.height) / 2 + offset);

            store.addMediaItem({
              id: createId('img'),
              kind: 'image',
              name: file.name || 'gorsel.png',
              dataUrl,
              x,
              y,
              width: fitted.width,
              height: fitted.height,
              rotation: 0,
              scaleX: 1,
              scaleY: 1,
              opacity: 1,
            });
            store.pushToast('Görsel tuvale eklendi.', 'success');
          }
        } catch (err) {
          console.error('[SnowScreen] Media import failed:', err);
          store.pushToast(
            `Görsel yüklenemedi: ${err instanceof Error ? err.message : 'Hata'}`,
            'error',
          );
        }
      }
    },
    [store],
  );

  // Clipboard paste (Ctrl+V) for images & GIFs
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (store.isClickThrough) return;
      const items = e.clipboardData?.items;
      if (!items) return;

      const pastedFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) pastedFiles.push(file);
        }
      }
      if (pastedFiles.length > 0) {
        e.preventDefault();
        void importFiles(pastedFiles);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [importFiles, store.isClickThrough]);

  // Local keyboard shortcuts when SnowScreen is focused
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;

      if (mod && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        store.undo();
        return;
      }
      if (
        (mod && e.key.toLowerCase() === 'y') ||
        (mod && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        store.redo();
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && store.selection) {
        e.preventDefault();
        store.deleteSelection();
        return;
      }

      if (e.key === 'Escape') {
        store.setSelection(null);
        return;
      }

      // Quick single-key tool switching (no modifier keys)
      if (!mod && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'v') store.setTool('select');
        else if (key === 'p') store.setTool('pen');
        else if (key === 'h') store.setTool('highlighter');
        else if (key === 'e') store.setTool('eraser');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [store]);

  // Drag & Drop handlers on window
  const dragDepthRef = useRef(0);
  const handleDragEnter = (e: React.DragEvent) => {
    if (store.isClickThrough) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (store.isClickThrough) return;
    e.preventDefault();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (store.isClickThrough) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFile(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    if (store.isClickThrough) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void importFiles(e.dataTransfer.files, { x: e.clientX, y: e.clientY });
    }
  };

  /**
   * Captures the Konva Stage cleanly with Transformer handles temporarily hidden.
   */
  const captureCleanStageDataUrl = (): string | null => {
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
  };

  const handleExportTransparentPng = async () => {
    const dataUrl = captureCleanStageDataUrl();
    if (!dataUrl) return;
    const res = await savePngDataUrl(dataUrl);
    if (!res.canceled) {
      store.pushToast(res.message, res.ok ? 'success' : 'error');
    }
  };

  const handleExportFullScreenshot = async () => {
    const dataUrl = captureCleanStageDataUrl();
    if (!dataUrl) return;
    const res = await saveFullDesktopScreenshot(dataUrl);
    if (!res.canceled) {
      store.pushToast(res.message, res.ok ? 'success' : 'error');
    }
  };

  const handleSaveProject = async () => {
    const res = await saveSnowProject(store.document);
    if (!res.canceled) {
      store.pushToast(res.message, res.ok ? 'success' : 'error');
    }
  };

  const handleOpenProject = async () => {
    if (window.snowAPI) {
      const res = await window.snowAPI.openProject();
      if (res.canceled) return;
      if (res.error || !res.content) {
        store.pushToast(res.error ?? 'Proje okunamadı.', 'error');
        return;
      }
      try {
        const doc = parseSnowProjectJson(res.content);
        store.loadDocument(doc);
      } catch (err) {
        store.pushToast(err instanceof Error ? err.message : 'Geçersiz proje dosyası.', 'error');
      }
      return;
    }

    projectInputRef.current?.click();
  };

  const handleToggleClickThrough = () => {
    if (window.snowAPI) {
      void window.snowAPI.toggleClickThrough();
    } else {
      store.setIsClickThrough((prev) => !prev);
    }
  };

  const handleToggleVisibility = () => {
    if (window.snowAPI) {
      void window.snowAPI.toggleVisibility();
    } else {
      store.setIsOverlayVisible((prev) => !prev);
    }
  };

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-transparent"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden native file inputs for media & browser-fallback .snow project loading */}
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
              store.loadDocument(doc);
            } catch (err) {
              store.pushToast(
                err instanceof Error ? err.message : 'Proje dosyası geçersiz.',
                'error',
              );
            }
            e.target.value = '';
          }
        }}
      />

      {/* Interactive Konva Overlay Canvas */}
      <SnowCanvas
        stageRef={stageRef}
        transformerLayerRef={transformerLayerRef}
        documentData={store.document}
        tool={store.tool}
        color={store.color}
        strokeWidth={store.strokeWidth}
        isClickThrough={store.isClickThrough}
        selection={store.selection}
        onSelect={store.setSelection}
        onSelectionBoundsChange={setSelectionBounds}
        onAddStroke={store.addStroke}
        onAddShape={store.addShape}
        onUpdateShape={store.updateShape}
        onUpdateMediaItem={store.updateMediaItem}
      />

      {/* Non-blocking Snowfall Easter Egg */}
      <SnowfallOverlay enabled={store.snowfallEnabled} />

      {/* Selected Image / GIF / Shape Floating Context Menu */}
      <MediaContextMenu
        selection={store.selection}
        bounds={selectionBounds}
        mediaItems={store.document.mediaItems}
        shapes={store.document.shapes}
        isClickThrough={store.isClickThrough}
        onUpdateMediaItem={store.updateMediaItem}
        onUpdateShape={store.updateShape}
        onReorderMedia={store.reorderMediaItem}
        onDelete={store.deleteSelection}
        onToast={(text, tone) => store.pushToast(text, tone)}
        onUiHoverChange={handleUiHoverChange}
      />

      {/* Draggable & Collapsible Floating Toolbar */}
      <FloatingToolbar
        tool={store.tool}
        color={store.color}
        strokeWidth={store.strokeWidth}
        theme={store.theme}
        snowfallEnabled={store.snowfallEnabled}
        isClickThrough={store.isClickThrough}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        onSelectTool={store.setTool}
        onChangeColor={store.setColor}
        onChangeStrokeWidth={store.setStrokeWidth}
        onChangeTheme={store.setTheme}
        onToggleSnowfall={() => store.setSnowfallEnabled((v) => !v)}
        onToggleClickThrough={handleToggleClickThrough}
        onToggleVisibility={handleToggleVisibility}
        onUndo={store.undo}
        onRedo={store.redo}
        onClearCanvas={store.clearCanvas}
        onPickMediaFiles={() => fileInputRef.current?.click()}
        onExportTransparentPng={handleExportTransparentPng}
        onExportFullScreenshot={handleExportFullScreenshot}
        onSaveProject={handleSaveProject}
        onOpenProject={handleOpenProject}
        onQuit={() => window.snowAPI?.quitApp()}
        onUiHoverChange={handleUiHoverChange}
      />

      {/* Mode Badge & Toast Notifications */}
      <StatusHud
        isClickThrough={store.isClickThrough}
        toasts={store.toasts}
        onUndo={store.undo}
        onDismissToast={store.dismissToast}
        onToggleMode={handleToggleClickThrough}
        onUiHoverChange={handleUiHoverChange}
      />

      {/* File Drag & Drop Indicator */}
      <DropZoneOverlay visible={isDraggingFile} />
    </div>
  );
}

export default App;
