import { useCallback, useEffect, useState } from 'react';
import {
  EMPTY_DOCUMENT,
  type CanvasDocument,
  type MediaItem,
  type SelectionTarget,
  type ShapeItem,
  type StrokeItem,
  type ThemeId,
  type ToastMessage,
  type ToolType,
} from '../types/canvas';
import { createId } from '../utils/id';

const THEME_STORAGE_KEY = 'snowscreen:theme';
const MAX_HISTORY = 50;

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

interface HistoryState {
  past: CanvasDocument[];
  present: CanvasDocument;
  future: CanvasDocument[];
}

export function useSnowStore() {
  const [tool, setTool] = useState<ToolType>('pen');
  const [color, setColor] = useState<string>('#0ea5e9');
  const [strokeWidth, setStrokeWidth] = useState<number>(5);
  const [theme, setThemeState] = useState<ThemeId>(readInitialTheme);
  const [snowfallEnabled, setSnowfallEnabled] = useState<boolean>(false);
  const [isClickThrough, setIsClickThrough] = useState<boolean>(false);
  const [isOverlayVisible, setIsOverlayVisible] = useState<boolean>(true);
  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [history, setHistory] = useState<HistoryState>({
    past: [],
    present: EMPTY_DOCUMENT,
    future: [],
  });

  // Sync theme attribute on documentElement + persist in localStorage
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const setTheme = useCallback((next: ThemeId) => {
    setThemeState(next);
  }, []);

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info', canUndo = false) => {
      const id = createId('toast');
      setToasts((prev) => [...prev.slice(-2), { id, text, tone, canUndo }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, canUndo ? 4500 : 2800);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const commitDocument = useCallback((updater: (doc: CanvasDocument) => CanvasDocument) => {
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

  /**
   * Mutates the current document without adding a new undo snapshot
   * (useful for live slider scrubbing, then calling commitSnapshot if needed).
   */
  const updateDocumentSilent = useCallback((updater: (doc: CanvasDocument) => CanvasDocument) => {
    setHistory((prev) => ({
      ...prev,
      present: updater(prev.present),
    }));
  }, []);

  const undo = useCallback(() => {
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
      fn((doc) => ({
        ...doc,
        shapes: doc.shapes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }));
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
      setTool('select');
    },
    [commitDocument],
  );

  const updateMediaItem = useCallback(
    (id: string, patch: Partial<MediaItem>, recordHistory = true) => {
      const fn = recordHistory ? commitDocument : updateDocumentSilent;
      fn((doc) => ({
        ...doc,
        mediaItems: doc.mediaItems.map((m) =>
          m.id === id ? ({ ...m, ...patch } as MediaItem) : m,
        ),
      }));
    },
    [commitDocument, updateDocumentSilent],
  );

  const reorderMediaItem = useCallback(
    (id: string, direction: 'front' | 'forward' | 'backward' | 'back') => {
      commitDocument((doc) => {
        const idx = doc.mediaItems.findIndex((m) => m.id === id);
        if (idx === -1) return doc;
        const items = [...doc.mediaItems];
        const [item] = items.splice(idx, 1);

        if (direction === 'front') {
          items.push(item);
        } else if (direction === 'back') {
          items.unshift(item);
        } else if (direction === 'forward') {
          items.splice(Math.min(items.length, idx + 1), 0, item);
        } else {
          items.splice(Math.max(0, idx - 1), 0, item);
        }

        return { ...doc, mediaItems: items };
      });
    },
    [commitDocument],
  );

  const deleteSelection = useCallback(() => {
    if (!selection) return;
    if (selection.kind === 'media') {
      commitDocument((doc) => ({
        ...doc,
        mediaItems: doc.mediaItems.filter((m) => m.id !== selection.id),
      }));
    } else {
      commitDocument((doc) => ({
        ...doc,
        shapes: doc.shapes.filter((s) => s.id !== selection.id),
      }));
    }
    setSelection(null);
  }, [commitDocument, selection]);

  const clearCanvas = useCallback(() => {
    const { strokes, shapes, mediaItems } = history.present;
    if (strokes.length === 0 && shapes.length === 0 && mediaItems.length === 0) {
      pushToast('Tuval zaten boş.', 'info');
      return;
    }
    commitDocument(() => EMPTY_DOCUMENT);
    setSelection(null);
    pushToast('Tuval temizlendi. Geri almak için Ctrl+Z kullanın.', 'warning', true);
  }, [commitDocument, history.present, pushToast]);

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
    undo,
    redo,
    addStroke,
    addShape,
    updateShape,
    addMediaItem,
    updateMediaItem,
    reorderMediaItem,
    deleteSelection,
    clearCanvas,
    loadDocument,
  };
}

export type SnowStore = ReturnType<typeof useSnowStore>;
