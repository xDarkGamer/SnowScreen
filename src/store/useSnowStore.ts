import { useCallback, useEffect, useRef, useState } from 'react';
import {
  EMPTY_DOCUMENT,
  type BoardMode,
  type CanvasDocument,
  type ImageMediaItem,
  type MediaItem,
  type PresetId,
  type SelectionTarget,
  type ShapeItem,
  type StepStampItem,
  type StrokeItem,
  type TextItem,
  type ThemeId,
  type ToastMessage,
  type ToolType,
} from '../types/canvas';
import { createId } from '../utils/id';

const THEME_STORAGE_KEY = 'snowscreen:theme';
const MAX_HISTORY = 30;
const VALID_PRESET_IDS = new Set<PresetId>([
  'newyear',
  'winter',
  'cyber',
  'sakura',
  'presentation',
]);

export function detectActivePresetId(doc: CanvasDocument): PresetId | null {
  const collections = [doc.mediaItems, doc.texts, doc.shapes, doc.steps];
  for (const list of collections) {
    for (const item of list) {
      if (item.presetId && VALID_PRESET_IDS.has(item.presetId as PresetId)) {
        return item.presetId as PresetId;
      }
    }
  }
  return null;
}

function readInitialTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'frost' || saved === 'midnight' || saved === 'neon') {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'frost';
}

function hasPatchDiff<T extends object>(item: T, patch: Partial<T>): boolean {
  const rec = item as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined && rec[key] !== value) {
      return true;
    }
  }
  return false;
}

interface HistoryState {
  past: CanvasDocument[];
  present: CanvasDocument;
  future: CanvasDocument[];
}

export function useSnowStore() {
  const [tool, setToolState] = useState<ToolType>('pen');
  const [color, setColor] = useState<string>('#0ea5e9');
  const [strokeWidth, setStrokeWidth] = useState<number>(5);
  const [stabilizerEnabled, setStabilizerEnabled] = useState<boolean>(true);
  const [boardMode, setBoardMode] = useState<BoardMode>('transparent');
  const [spotlightEnabled, setSpotlightEnabled] = useState<boolean>(false);
  const [theme, setThemeState] = useState<ThemeId>(readInitialTheme);
  const [snowfallEnabled, setSnowfallEnabled] = useState<boolean>(false);
  // Start in Click-Through mode to match the Tauri Rust backend default
  const [isClickThrough, setIsClickThrough] = useState<boolean>(true);
  const [isOverlayVisible, setIsOverlayVisible] = useState<boolean>(true);
  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [history, setHistory] = useState<HistoryState>({
    past: [],
    present: EMPTY_DOCUMENT,
    future: [],
  });

  const activePresetId = detectActivePresetId(history.present);

  const presentRef = useRef<CanvasDocument>(history.present);
  presentRef.current = history.present;
  const pendingSnapshotRef = useRef<CanvasDocument | null>(null);

  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const setTool = useCallback((next: ToolType) => {
    setToolState(next);
    if (next !== 'select') {
      setSelection(null);
    }
  }, []);

  const setTheme = useCallback((next: ThemeId) => {
    setThemeState(next);
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info', canUndo = false) => {
      const id = createId('toast');
      setToasts((prev) => {
        const trimmed = prev.slice(-2);
        const dropped = prev.slice(0, Math.max(0, prev.length - 2));
        for (const item of dropped) {
          const oldTimer = toastTimersRef.current.get(item.id);
          if (oldTimer) {
            clearTimeout(oldTimer);
            toastTimersRef.current.delete(item.id);
          }
        }
        return [...trimmed, { id, text, tone, canUndo }];
      });

      const timer = setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, canUndo ? 4500 : 2800);
      toastTimersRef.current.set(id, timer);
    },
    [],
  );

  const commitDocument = useCallback((updater: (doc: CanvasDocument) => CanvasDocument) => {
    pendingSnapshotRef.current = null;
    setHistory((prev) => {
      const nextPresent = updater(prev.present);
      if (nextPresent === prev.present) return prev;
      const nextPast = [...prev.past, prev.present].slice(-MAX_HISTORY);
      return {
        past: nextPast,
        present: nextPresent,
        future: [],
      };
    });
  }, []);

  const beginHistorySnapshot = useCallback(() => {
    pendingSnapshotRef.current = presentRef.current;
  }, []);

  const updateDocumentSilent = useCallback((updater: (doc: CanvasDocument) => CanvasDocument) => {
    setHistory((prev) => {
      const nextPresent = updater(prev.present);
      if (nextPresent === prev.present) return prev;
      const snap = pendingSnapshotRef.current;
      if (snap !== null) {
        pendingSnapshotRef.current = null;
        return {
          past: [...prev.past, snap].slice(-MAX_HISTORY),
          present: nextPresent,
          future: [],
        };
      }
      return {
        ...prev,
        present: nextPresent,
      };
    });
  }, []);

  const undo = useCallback(() => {
    pendingSnapshotRef.current = null;
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future].slice(0, MAX_HISTORY),
      };
    });
    setSelection(null);
  }, []);

  const redo = useCallback(() => {
    pendingSnapshotRef.current = null;
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        past: [...prev.past, prev.present].slice(-MAX_HISTORY),
        present: next,
        future: prev.future.slice(1),
      };
    });
    setSelection(null);
  }, []);

  const addStroke = useCallback(
    (stroke: StrokeItem) => {
      commitDocument((doc) => ({
        ...doc,
        strokes: [...doc.strokes, stroke],
      }));
    },
    [commitDocument],
  );

  const addShape = useCallback(
    (shape: ShapeItem) => {
      commitDocument((doc) => ({
        ...doc,
        shapes: [...doc.shapes, shape],
      }));
    },
    [commitDocument],
  );

  const updateShape = useCallback(
    (id: string, patch: Partial<ShapeItem>, recordHistory = true) => {
      const fn = recordHistory ? commitDocument : updateDocumentSilent;
      fn((doc) => {
        const target = doc.shapes.find((s) => s.id === id);
        if (!target || !hasPatchDiff(target, patch)) return doc;
        return {
          ...doc,
          shapes: doc.shapes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        };
      });
    },
    [commitDocument, updateDocumentSilent],
  );

  const addText = useCallback(
    (item: TextItem) => {
      commitDocument((doc) => ({
        ...doc,
        texts: [...doc.texts, item],
      }));
    },
    [commitDocument],
  );

  const updateText = useCallback(
    (id: string, patch: Partial<TextItem>, recordHistory = true) => {
      const fn = recordHistory ? commitDocument : updateDocumentSilent;
      fn((doc) => {
        const target = doc.texts.find((t) => t.id === id);
        if (!target || !hasPatchDiff(target, patch)) return doc;
        return {
          ...doc,
          texts: doc.texts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        };
      });
    },
    [commitDocument, updateDocumentSilent],
  );

  const addStepStamp = useCallback(
    (item: StepStampItem) => {
      commitDocument((doc) => ({
        ...doc,
        steps: [...doc.steps, item],
      }));
    },
    [commitDocument],
  );

  const updateStepStamp = useCallback(
    (id: string, patch: Partial<StepStampItem>, recordHistory = true) => {
      const fn = recordHistory ? commitDocument : updateDocumentSilent;
      fn((doc) => {
        const target = doc.steps.find((s) => s.id === id);
        if (!target || !hasPatchDiff(target, patch)) return doc;
        return {
          ...doc,
          steps: doc.steps.map((s) => (s.id === id ? { ...s, ...patch } : s)),
        };
      });
    },
    [commitDocument, updateDocumentSilent],
  );

  const addMediaItem = useCallback(
    (item: MediaItem) => {
      commitDocument((doc) => ({
        ...doc,
        mediaItems: [...doc.mediaItems, item],
      }));
      setSelection({ kind: 'media', id: item.id });
      setToolState('select');
    },
    [commitDocument],
  );

  const updateMediaItem = useCallback(
    (id: string, patch: Partial<MediaItem>, recordHistory = true) => {
      const fn = recordHistory ? commitDocument : updateDocumentSilent;
      fn((doc) => {
        const target = doc.mediaItems.find((m) => m.id === id);
        if (!target || !hasPatchDiff(target, patch)) return doc;
        return {
          ...doc,
          mediaItems: doc.mediaItems.map((m) =>
            m.id === id ? ({ ...m, ...patch } as MediaItem) : m,
          ),
        };
      });
    },
    [commitDocument, updateDocumentSilent],
  );

  const reorderMediaItem = useCallback(
    (id: string, direction: 'front' | 'forward' | 'backward' | 'back') => {
      commitDocument((doc) => {
        const idx = doc.mediaItems.findIndex((m) => m.id === id);
        if (idx === -1) return doc;

        const maxIdx = doc.mediaItems.length - 1;
        let targetIdx = idx;
        if (direction === 'front') targetIdx = maxIdx;
        else if (direction === 'back') targetIdx = 0;
        else if (direction === 'forward') targetIdx = Math.min(maxIdx, idx + 1);
        else targetIdx = Math.max(0, idx - 1);

        if (targetIdx === idx) return doc;

        const items = [...doc.mediaItems];
        const [item] = items.splice(idx, 1);
        items.splice(targetIdx, 0, item);

        return { ...doc, mediaItems: items };
      });
    },
    [commitDocument],
  );

  const applyPresetItems = useCallback(
    (
      presetId: PresetId,
      payload: { mediaItems: ImageMediaItem[]; texts: TextItem[] },
    ) => {
      void presetId;
      commitDocument((doc) => ({
        ...doc,
        mediaItems: [
          ...doc.mediaItems.filter((m) => !m.presetId),
          ...payload.mediaItems,
        ],
        texts: [...doc.texts.filter((t) => !t.presetId), ...payload.texts],
        shapes: doc.shapes.filter((s) => !s.presetId),
        steps: doc.steps.filter((s) => !s.presetId),
      }));
      setSelection(null);
    },
    [commitDocument],
  );

  const clearPresetItems = useCallback(() => {
    const doc = presentRef.current;
    const hasPreset =
      doc.mediaItems.some((m) => Boolean(m.presetId)) ||
      doc.texts.some((t) => Boolean(t.presetId)) ||
      doc.shapes.some((s) => Boolean(s.presetId)) ||
      doc.steps.some((s) => Boolean(s.presetId));
    if (!hasPreset) {
      return;
    }
    commitDocument((cur) => ({
      ...cur,
      mediaItems: cur.mediaItems.filter((m) => !m.presetId),
      texts: cur.texts.filter((t) => !t.presetId),
      shapes: cur.shapes.filter((s) => !s.presetId),
      steps: cur.steps.filter((s) => !s.presetId),
    }));
    setSelection(null);
  }, [commitDocument]);

  const deleteSelection = useCallback(() => {
    if (!selection) return;
    if (selection.kind === 'media') {
      commitDocument((doc) => {
        if (!doc.mediaItems.some((m) => m.id === selection.id)) return doc;
        return {
          ...doc,
          mediaItems: doc.mediaItems.filter((m) => m.id !== selection.id),
        };
      });
    } else if (selection.kind === 'shape') {
      commitDocument((doc) => {
        if (!doc.shapes.some((s) => s.id === selection.id)) return doc;
        return {
          ...doc,
          shapes: doc.shapes.filter((s) => s.id !== selection.id),
        };
      });
    } else if (selection.kind === 'text') {
      commitDocument((doc) => {
        if (!doc.texts.some((t) => t.id === selection.id)) return doc;
        return {
          ...doc,
          texts: doc.texts.filter((t) => t.id !== selection.id),
        };
      });
    } else {
      commitDocument((doc) => {
        if (!doc.steps.some((s) => s.id === selection.id)) return doc;
        return {
          ...doc,
          steps: doc.steps.filter((s) => s.id !== selection.id),
        };
      });
    }
    setSelection(null);
  }, [commitDocument, selection]);

  const clearCanvas = useCallback(() => {
    const { strokes, shapes, mediaItems, texts, steps } = presentRef.current;
    if (
      strokes.length === 0 &&
      shapes.length === 0 &&
      mediaItems.length === 0 &&
      texts.length === 0 &&
      steps.length === 0
    ) {
      pushToast('Tuval zaten boş.', 'info');
      return;
    }
    commitDocument(() => EMPTY_DOCUMENT);
    setSelection(null);
    pushToast('Tuval temizlendi. Geri almak için Ctrl+Z kullanın.', 'warning', true);
  }, [commitDocument, pushToast]);

  const loadDocument = useCallback(
    (doc: CanvasDocument) => {
      commitDocument(() => doc);
      setSelection(null);
      pushToast('Proje başarıyla yüklendi!', 'success');
    },
    [commitDocument, pushToast],
  );

  return {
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
    isOverlayVisible,
    setIsOverlayVisible,
    selection,
    setSelection,
    toasts,
    pushToast,
    dismissToast,
    document: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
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
  };
}

export type SnowStore = ReturnType<typeof useSnowStore>;
