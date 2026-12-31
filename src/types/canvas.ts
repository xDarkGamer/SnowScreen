export type BrushType =
  | 'pen'
  | 'highlighter'
  | 'neon'
  | 'calligraphy'
  | 'dashed'
  | 'rainbow'
  | 'laser';

export type PersistentBrushType = Exclude<BrushType, 'laser'>;

export type ToolType =
  | 'select'
  | BrushType
  | 'eraser'
  | 'arrow'
  | 'rect'
  | 'circle'
  | 'line'
  | 'text'
  | 'step';

export type BoardMode = 'transparent' | 'whiteboard' | 'blackboard';

export type ThemeId = 'frost' | 'midnight' | 'neon';

export type PresetId = 'newyear' | 'winter' | 'cyber' | 'sakura' | 'presentation';

export interface StrokeItem {
  id: string;
  tool: PersistentBrushType | 'eraser';
  points: number[];
  /** Variable stroke widths per point pair (used by calligraphy brush) */
  widths?: number[];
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
  presetId?: string;
}

export interface TextItem {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  rotation: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
  presetId?: string;
}

export interface StepStampItem {
  id: string;
  number: number;
  x: number;
  y: number;
  radius: number;
  color: string;
  opacity: number;
  presetId?: string;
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
  presetId?: string;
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
  presetId?: string;
}

export type MediaItem = ImageMediaItem | GifMediaItem;

export interface CanvasDocument {
  strokes: StrokeItem[];
  shapes: ShapeItem[];
  mediaItems: MediaItem[];
  texts: TextItem[];
  steps: StepStampItem[];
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
  | { kind: 'text'; id: string }
  | { kind: 'step'; id: string }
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

export const BRUSH_TYPES = new Set<BrushType>([
  'pen',
  'highlighter',
  'neon',
  'calligraphy',
  'dashed',
  'rainbow',
  'laser',
]);

export const EMPTY_DOCUMENT: CanvasDocument = {
  strokes: [],
  shapes: [],
  mediaItems: [],
  texts: [],
  steps: [],
};
