export type ToolType =
  | 'select'
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'arrow'
  | 'rect'
  | 'circle'
  | 'line';

export type ThemeId = 'frost' | 'midnight' | 'neon';

export interface StrokeItem {
  id: string;
  tool: 'pen' | 'highlighter' | 'eraser';
  points: number[];
  color: string;
  strokeWidth: number;
  opacity: number;
}

export interface ShapeItem {
  id: string;
  type: 'arrow' | 'rect' | 'circle' | 'line';
  x: number;
  y: number;
  width: number;
  height: number;
  /** End point relative to (x, y) for line/arrow */
  endX?: number;
  endY?: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  color: string;
  strokeWidth: number;
  opacity: number;
}

export interface ImageMediaItem {
  id: string;
  kind: 'image';
  name: string;
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  bgRemoved?: boolean;
}

export interface GifMediaItem {
  id: string;
  kind: 'gif';
  name: string;
  dataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  speed: number;
  isPlaying: boolean;
}

export type MediaItem = ImageMediaItem | GifMediaItem;

export interface CanvasDocument {
  strokes: StrokeItem[];
  shapes: ShapeItem[];
  mediaItems: MediaItem[];
}

export interface SnowProjectFile {
  version: 1;
  app: 'SnowScreen';
  savedAt: string;
  document: CanvasDocument;
}

export type SelectionTarget =
  | { kind: 'media'; id: string }
  | { kind: 'shape'; id: string }
  | null;

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'info' | 'success' | 'warning' | 'error';
  canUndo?: boolean;
}

export const PRESET_COLORS = [
  '#0ea5e9', // Ice Sky
  '#ef4444', // Crimson
  '#f97316', // Orange
  '#facc15', // Sun Yellow
  '#22c55e', // Emerald
  '#a855f7', // Violet
  '#ec4899', // Pink
  '#ffffff', // Snow White
  '#0f172a', // Obsidian
] as const;

export const EMPTY_DOCUMENT: CanvasDocument = {
  strokes: [],
  shapes: [],
  mediaItems: [],
};
