import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import Konva from 'konva';
import {
  Arrow,
  Circle,
  Ellipse,
  Group,
  Layer,
  Line,
  Rect,
  Shape,
  Stage,
  Text,
  Transformer,
} from 'react-konva';
import type {
  BoardMode,
  CanvasDocument,
  MediaItem,
  SelectionTarget,
  ShapeItem,
  StepStampItem,
  StrokeItem,
  TextItem,
  ToolType,
} from '../types/canvas';
import { createId } from '../utils/id';
import { GifKonvaImage } from './GifKonvaImage';
import { ImageKonvaNode } from './ImageKonvaNode';

// Cap pixel ratio to cut VRAM / canvas bitmap memory on HiDPI displays
Konva.pixelRatio = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.5);

export interface SelectionBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface LaserStroke {
  points: number[];
  color: string;
  strokeWidth: number;
  createdAt: number;
}

interface EditingTextState {
  id: string | null;
  x: number;
  y: number;
  value: string;
  color: string;
  fontSize: number;
}

interface SnowCanvasProps {
  stageRef: React.MutableRefObject<Konva.Stage | null>;
  transformerLayerRef: React.MutableRefObject<Konva.Layer | null>;
  documentData: CanvasDocument;
  tool: ToolType;
  color: string;
  strokeWidth: number;
  stabilizerEnabled: boolean;
  boardMode: BoardMode;
  isClickThrough: boolean;
  unlockedMediaId: string | null;
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget) => void;
  onUnlockMedia: (id: string | null) => void;
  onSelectionBoundsChange: (bounds: SelectionBounds | null) => void;
  onAddStroke: (stroke: StrokeItem) => void;
  onAddShape: (shape: ShapeItem) => void;
  onUpdateShape: (id: string, patch: Partial<ShapeItem>) => void;
  onAddText: (item: TextItem) => void;
  onUpdateText: (id: string, patch: Partial<TextItem>) => void;
  onAddStepStamp: (item: StepStampItem) => void;
  onUpdateStepStamp: (id: string, patch: Partial<StepStampItem>) => void;
  onUpdateMediaItem: (id: string, patch: Partial<MediaItem>) => void;
}

const FREEHAND_TOOLS = new Set<ToolType>([
  'pen',
  'highlighter',
  'neon',
  'calligraphy',
  'dashed',
  'rainbow',
  'eraser',
]);
const SHAPE_TOOLS = new Set<ToolType>(['arrow', 'rect', 'circle', 'line']);
const MIN_POINT_DISTANCE_PX = 1.8;
const LASER_LIFETIME_MS = 2200;
const STABILIZER_ALPHA = 0.42;

function computeCalligraphyWidth(
  prevX: number,
  prevY: number,
  x: number,
  y: number,
  baseWidth: number,
): number {
  const dist = Math.hypot(x - prevX, y - prevY);
  const speedFactor = Math.max(0.32, Math.min(1.55, 1.45 - dist / 24));
  return Math.max(1.2, baseWidth * speedFactor * 1.15);
}

export function SnowCanvas({
  stageRef,
  transformerLayerRef,
  documentData,
  tool,
  color,
  strokeWidth,
  stabilizerEnabled,
  boardMode,
  isClickThrough,
  unlockedMediaId,
  selection,
  onSelect,
  onUnlockMedia,
  onSelectionBoundsChange,
  onAddStroke,
  onAddShape,
  onUpdateShape,
  onAddText,
  onUpdateText,
  onAddStepStamp,
  onUpdateStepStamp,
  onUpdateMediaItem,
}: SnowCanvasProps) {
  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));

  const [draftStroke, setDraftStroke] = useState<StrokeItem | null>(null);
  const [draftShape, setDraftShape] = useState<ShapeItem | null>(null);
  const [editingText, setEditingText] = useState<EditingTextState | null>(null);
  const [hasActiveLaser, setHasActiveLaser] = useState(false);

  const isDrawingRef = useRef(false);
  const draftStrokeRef = useRef<StrokeItem | null>(null);
  const draftShapeRef = useRef<ShapeItem | null>(null);
  const shapeOriginRef = useRef<{ x: number; y: number } | null>(null);
  const freehandOriginRef = useRef<{ x: number; y: number } | null>(null);

  const laserCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const laserStrokesRef = useRef<LaserStroke[]>([]);
  const activeLaserRef = useRef<LaserStroke | null>(null);
  const laserRafRef = useRef<number>(0);

  const nodeMapRef = useRef<Map<string, Konva.Node>>(new Map());
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const textCommittedRef = useRef(false);

  const strokesRef = useRef(documentData.strokes);
  strokesRef.current = documentData.strokes;

  const selectedShape =
    selection?.kind === 'shape'
      ? documentData.shapes.find((s) => s.id === selection.id) ?? null
      : null;
  const selectedIsLineLikeRef = useRef(false);
  selectedIsLineLikeRef.current =
    selectedShape?.type === 'line' || selectedShape?.type === 'arrow';

  const canSelectUnlocked = isClickThrough && unlockedMediaId !== null;
  const canEditSelection = !isClickThrough && tool === 'select';

  useEffect(() => {
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (editingText) {
      textCommittedRef.current = false;
      window.setTimeout(() => textInputRef.current?.focus(), 10);
    }
  }, [editingText]);

  // Ephemeral laser fading animation loop (mounts canvas ONLY when active strokes exist)
  const ensureLaserLoop = useCallback(() => {
    if (laserRafRef.current !== 0) return;
    setHasActiveLaser(true);

    const renderFrame = () => {
      const canvas = laserCanvasRef.current;
      const now = performance.now();

      laserStrokesRef.current = laserStrokesRef.current.filter(
        (s) => now - s.createdAt < LASER_LIFETIME_MS,
      );

      const active = activeLaserRef.current;
      const total = laserStrokesRef.current.length + (active ? 1 : 0);

      if (canvas) {
        if (canvas.width !== window.innerWidth || canvas.height !== window.innerHeight) {
          canvas.width = window.innerWidth;
          canvas.height = window.innerHeight;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          const drawOne = (s: LaserStroke, alpha: number) => {
            if (s.points.length < 4 || alpha <= 0.01) return;
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(s.points[0], s.points[1]);
            for (let i = 2; i < s.points.length; i += 2) {
              ctx.lineTo(s.points[i], s.points[i + 1]);
            }
            ctx.globalAlpha = alpha * 0.45;
            ctx.strokeStyle = s.color;
            ctx.lineWidth = s.strokeWidth * 2.8;
            ctx.stroke();

            ctx.globalAlpha = alpha;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = Math.max(1.8, s.strokeWidth * 0.72);
            ctx.stroke();
            ctx.restore();
          };

          for (const s of laserStrokesRef.current) {
            const age = now - s.createdAt;
            drawOne(s, Math.max(0, 1 - age / LASER_LIFETIME_MS));
          }
          if (active) {
            drawOne(active, 1);
          }
        }
      }

      if (total > 0) {
        laserRafRef.current = requestAnimationFrame(renderFrame);
      } else {
        laserRafRef.current = 0;
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
        setHasActiveLaser(false);
      }
    };

    laserRafRef.current = requestAnimationFrame(renderFrame);
  }, []);

  useEffect(() => {
    return () => {
      if (laserRafRef.current !== 0) {
        cancelAnimationFrame(laserRafRef.current);
        laserRafRef.current = 0;
      }
    };
  }, []);

  const registerNode = useCallback((id: string, node: Konva.Node | null) => {
    if (node) {
      nodeMapRef.current.set(id, node);
    } else {
      nodeMapRef.current.delete(id);
    }
  }, []);

  const syncSelectionBounds = useCallback(() => {
    if (!selection || (isClickThrough && unlockedMediaId === null)) {
      onSelectionBoundsChange(null);
      return;
    }
    const node = nodeMapRef.current.get(selection.id);
    if (!node) {
      onSelectionBoundsChange(null);
      return;
    }
    const rect = node.getClientRect({ skipShadow: true, skipStroke: false });
    onSelectionBoundsChange({
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    });
  }, [isClickThrough, onSelectionBoundsChange, selection, unlockedMediaId]);

  const commitActiveDraft = useCallback(() => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    shapeOriginRef.current = null;
    freehandOriginRef.current = null;

    if (activeLaserRef.current) {
      const finished = { ...activeLaserRef.current, createdAt: performance.now() };
      activeLaserRef.current = null;
      laserStrokesRef.current.push(finished);
      ensureLaserLoop();
    }

    const stroke = draftStrokeRef.current;
    draftStrokeRef.current = null;
    if (stroke) {
      setDraftStroke(null);
      if (stroke.tool !== 'eraser' || strokesRef.current.some((s) => s.tool !== 'eraser')) {
        onAddStroke(stroke);
      }
    }

    const shape = draftShapeRef.current;
    draftShapeRef.current = null;
    if (shape) {
      setDraftShape(null);
      const isLineLike = shape.type === 'line' || shape.type === 'arrow';
      const dist = isLineLike
        ? Math.hypot(shape.endX ?? 0, shape.endY ?? 0)
        : Math.max(shape.width, shape.height);

      if (dist >= 4) {
        onAddShape(shape);
      }
    }
  }, [ensureLaserLoop, onAddShape, onAddStroke]);

  const commitActiveDraftRef = useRef(commitActiveDraft);
  commitActiveDraftRef.current = commitActiveDraft;

  useEffect(() => {
    const handleGlobalFinish = () => {
      if (isDrawingRef.current) {
        commitActiveDraftRef.current();
      }
    };

    window.addEventListener('mouseup', handleGlobalFinish);
    window.addEventListener('touchend', handleGlobalFinish);
    window.addEventListener('touchcancel', handleGlobalFinish);
    window.addEventListener('blur', handleGlobalFinish);
    return () => {
      window.removeEventListener('mouseup', handleGlobalFinish);
      window.removeEventListener('touchend', handleGlobalFinish);
      window.removeEventListener('touchcancel', handleGlobalFinish);
      window.removeEventListener('blur', handleGlobalFinish);
    };
  }, []);

  useEffect(() => {
    if (isDrawingRef.current) {
      commitActiveDraftRef.current();
    }
    if (isClickThrough && editingText) {
      textCommittedRef.current = true;
      setEditingText(null);
    }
  }, [editingText, isClickThrough, tool]);

  // Attach Konva Transformer to the selected node
  useEffect(() => {
    const tr = transformerRef.current;
    if (!tr) return;

    const allowed =
      selection !== null &&
      ((!isClickThrough && tool === 'select') ||
        (isClickThrough && unlockedMediaId !== null && selection.kind === 'media' && selection.id === unlockedMediaId));

    if (!allowed) {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      onSelectionBoundsChange(null);
      return;
    }

    const node = nodeMapRef.current.get(selection.id);
    if (node) {
      tr.nodes([node]);
      tr.getLayer()?.batchDraw();
      syncSelectionBounds();
    } else {
      tr.nodes([]);
      tr.getLayer()?.batchDraw();
      onSelectionBoundsChange(null);
    }
  }, [
    documentData.mediaItems,
    documentData.shapes,
    documentData.steps,
    documentData.texts,
    isClickThrough,
    onSelectionBoundsChange,
    selection,
    syncSelectionBounds,
    tool,
    unlockedMediaId,
  ]);

  const commitInlineText = () => {
    if (!editingText || textCommittedRef.current) return;
    textCommittedRef.current = true;
    const trimmed = editingText.value.trim();
    if (trimmed) {
      if (editingText.id) {
        onUpdateText(editingText.id, { text: trimmed });
      } else {
        onAddText({
          id: createId('txt'),
          text: trimmed,
          x: editingText.x,
          y: editingText.y,
          fontSize: editingText.fontSize,
          color: editingText.color,
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
          opacity: 1,
        });
      }
    }
    setEditingText(null);
  };

  const handlePointerDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if ('button' in e.evt && e.evt.button !== 0) return;

    if (editingText) {
      commitInlineText();
      return;
    }

    const stage = e.target.getStage();
    if (!stage) return;
    const pos = stage.getPointerPosition();
    if (!pos) return;

    const clickedEmpty = e.target === stage || e.target.id() === '__snow_board_bg__';

    if (canSelectUnlocked) {
      // Do not lock on accidental clicks inside the padded handle area;
      // users lock cleanly via double-click on media, Esc, Kilitle button, or StatusHud pill.
      return;
    }

    if (isClickThrough) return;

    if (tool === 'select') {
      if (clickedEmpty) {
        onSelect(null);
      }
      return;
    }

    if (selection) {
      onSelect(null);
    }

    if (tool === 'text') {
      setEditingText({
        id: null,
        x: pos.x,
        y: pos.y,
        value: '',
        color,
        fontSize: Math.max(18, Math.round(strokeWidth * 3.8)),
      });
      return;
    }

    if (tool === 'step') {
      const nextNum =
        documentData.steps.reduce((max, item) => Math.max(max, item.number), 0) + 1;
      onAddStepStamp({
        id: createId('step'),
        number: nextNum,
        x: pos.x,
        y: pos.y,
        radius: Math.max(16, Math.min(28, 12 + strokeWidth * 1.1)),
        color,
        opacity: 1,
      });
      return;
    }

    if (tool === 'laser') {
      isDrawingRef.current = true;
      freehandOriginRef.current = { x: pos.x, y: pos.y };
      activeLaserRef.current = {
        points: [pos.x, pos.y, pos.x + 0.1, pos.y + 0.1],
        color,
        strokeWidth: Math.max(3, strokeWidth),
        createdAt: performance.now(),
      };
      ensureLaserLoop();
      return;
    }

    if (FREEHAND_TOOLS.has(tool)) {
      isDrawingRef.current = true;
      freehandOriginRef.current = { x: pos.x, y: pos.y };
      const isHighlighter = tool === 'highlighter';
      const isEraser = tool === 'eraser';
      const nextStroke: StrokeItem = {
        id: createId('stroke'),
        tool: tool as StrokeItem['tool'],
        points: [pos.x, pos.y, pos.x + 0.1, pos.y + 0.1],
        widths: tool === 'calligraphy' ? [strokeWidth, strokeWidth] : undefined,
        color: isEraser ? '#000000' : color,
        strokeWidth: isHighlighter
          ? Math.max(14, strokeWidth * 3.2)
          : isEraser
            ? Math.max(12, strokeWidth * 2.6)
            : strokeWidth,
        opacity: isHighlighter ? 0.36 : 1,
      };
      draftStrokeRef.current = nextStroke;
      setDraftStroke(nextStroke);
      return;
    }

    if (SHAPE_TOOLS.has(tool)) {
      isDrawingRef.current = true;
      shapeOriginRef.current = { x: pos.x, y: pos.y };
      const shapeType = tool as ShapeItem['type'];
      const nextShape: ShapeItem = {
        id: createId('shape'),
        type: shapeType,
        x: pos.x,
        y: pos.y,
        width: 0,
        height: 0,
        endX: 0,
        endY: 0,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        color,
        strokeWidth,
        opacity: 1,
      };
      draftShapeRef.current = nextShape;
      setDraftShape(nextShape);
    }
  };

  const handlePointerMove = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (!isDrawingRef.current || isClickThrough) return;
    const stage = e.target.getStage();
    const pos = stage?.getPointerPosition();
    if (!pos) return;

    const isShift = Boolean('shiftKey' in e.evt && e.evt.shiftKey);

    if (activeLaserRef.current && freehandOriginRef.current) {
      const origin = freehandOriginRef.current;
      if (isShift) {
        activeLaserRef.current.points = [origin.x, origin.y, pos.x, pos.y];
      } else {
        const pts = activeLaserRef.current.points;
        const lastX = pts[pts.length - 2];
        const lastY = pts[pts.length - 1];
        if (Math.hypot(pos.x - lastX, pos.y - lastY) >= MIN_POINT_DISTANCE_PX) {
          pts.push(pos.x, pos.y);
        }
      }
      return;
    }

    const currentStroke = draftStrokeRef.current;
    if (currentStroke && freehandOriginRef.current) {
      if (isShift) {
        const origin = freehandOriginRef.current;
        const nextStroke: StrokeItem = {
          ...currentStroke,
          points: [origin.x, origin.y, pos.x, pos.y],
          widths:
            currentStroke.tool === 'calligraphy'
              ? [currentStroke.strokeWidth, currentStroke.strokeWidth * 0.7]
              : undefined,
        };
        draftStrokeRef.current = nextStroke;
        setDraftStroke(nextStroke);
        return;
      }

      const pts = currentStroke.points;
      const lastX = pts[pts.length - 2];
      const lastY = pts[pts.length - 1];
      if (Math.hypot(pos.x - lastX, pos.y - lastY) < MIN_POINT_DISTANCE_PX) {
        return;
      }
      const nextX = stabilizerEnabled
        ? lastX + (pos.x - lastX) * STABILIZER_ALPHA
        : pos.x;
      const nextY = stabilizerEnabled
        ? lastY + (pos.y - lastY) * STABILIZER_ALPHA
        : pos.y;

      const nextWidths =
        currentStroke.tool === 'calligraphy'
          ? [
              ...(currentStroke.widths ?? []),
              computeCalligraphyWidth(lastX, lastY, nextX, nextY, currentStroke.strokeWidth),
            ]
          : undefined;

      const nextStroke: StrokeItem = {
        ...currentStroke,
        points: [...pts, nextX, nextY],
        widths: nextWidths,
      };
      draftStrokeRef.current = nextStroke;
      setDraftStroke(nextStroke);
      return;
    }

    const currentShape = draftShapeRef.current;
    const origin = shapeOriginRef.current;
    if (currentShape && origin) {
      const dx = pos.x - origin.x;
      const dy = pos.y - origin.y;

      if (currentShape.type === 'line' || currentShape.type === 'arrow') {
        let endX = dx;
        let endY = dy;
        if (isShift) {
          const len = Math.hypot(dx, dy);
          const snappedAngle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
          endX = Math.cos(snappedAngle) * len;
          endY = Math.sin(snappedAngle) * len;
        }
        const nextShape: ShapeItem = {
          ...currentShape,
          endX,
          endY,
        };
        draftShapeRef.current = nextShape;
        setDraftShape(nextShape);
      } else {
        let width = Math.abs(dx);
        let height = Math.abs(dy);
        let minX = Math.min(origin.x, pos.x);
        let minY = Math.min(origin.y, pos.y);
        if (isShift) {
          const size = Math.max(width, height);
          width = size;
          height = size;
          minX = dx < 0 ? origin.x - size : origin.x;
          minY = dy < 0 ? origin.y - size : origin.y;
        }
        const nextShape: ShapeItem = {
          ...currentShape,
          x: minX,
          y: minY,
          width,
          height,
        };
        draftShapeRef.current = nextShape;
        setDraftShape(nextShape);
      }
    }
  };

  const handlePointerUp = () => {
    commitActiveDraft();
  };

  const renderShape = (shape: ShapeItem, isDraft = false) => {
    const selectShape = () => {
      if (!isDraft) onSelect({ kind: 'shape', id: shape.id });
    };

    const commonProps = {
      key: shape.id,
      id: shape.id,
      opacity: shape.opacity,
      rotation: shape.rotation,
      scaleX: shape.scaleX,
      scaleY: shape.scaleY,
      draggable: !isDraft && canEditSelection,
      listening: !isDraft && canEditSelection,
      onMouseDown: selectShape,
      onTouchStart: selectShape,
      onClick: selectShape,
      onTap: selectShape,
      onDragMove: syncSelectionBounds,
      onTransform: syncSelectionBounds,
      onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => {
        if (isDraft) return;
        const nx = shape.type === 'circle' ? e.target.x() - shape.width / 2 : e.target.x();
        const ny = shape.type === 'circle' ? e.target.y() - shape.height / 2 : e.target.y();
        onUpdateShape(shape.id, { x: nx, y: ny });
      },
      onTransformEnd: (e: Konva.KonvaEventObject<Event>) => {
        if (isDraft) return;
        const node = e.target;
        const sx = node.scaleX();
        const sy = node.scaleY();
        if (shape.type === 'rect') {
          node.scaleX(1);
          node.scaleY(1);
          onUpdateShape(shape.id, {
            x: node.x(),
            y: node.y(),
            width: Math.max(10, shape.width * Math.abs(sx)),
            height: Math.max(10, shape.height * Math.abs(sy)),
            rotation: node.rotation(),
            scaleX: 1,
            scaleY: 1,
          });
        } else if (shape.type === 'circle') {
          const nextW = Math.max(10, shape.width * Math.abs(sx));
          const nextH = Math.max(10, shape.height * Math.abs(sy));
          node.scaleX(1);
          node.scaleY(1);
          onUpdateShape(shape.id, {
            x: node.x() - nextW / 2,
            y: node.y() - nextH / 2,
            width: nextW,
            height: nextH,
            rotation: node.rotation(),
            scaleX: 1,
            scaleY: 1,
          });
        } else {
          const nextEndX = (shape.endX ?? 0) * sx;
          const nextEndY = (shape.endY ?? 0) * sy;
          node.scaleX(1);
          node.scaleY(1);
          onUpdateShape(shape.id, {
            x: node.x(),
            y: node.y(),
            endX: nextEndX,
            endY: nextEndY,
            rotation: node.rotation(),
            scaleX: 1,
            scaleY: 1,
          });
        }
      },
    };

    if (shape.type === 'rect') {
      return (
        <Rect
          {...commonProps}
          ref={(node) => !isDraft && registerNode(shape.id, node)}
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          stroke={shape.color}
          strokeWidth={shape.strokeWidth}
          cornerRadius={4}
        />
      );
    }

    if (shape.type === 'circle') {
      return (
        <Ellipse
          {...commonProps}
          ref={(node) => !isDraft && registerNode(shape.id, node)}
          x={shape.x + shape.width / 2}
          y={shape.y + shape.height / 2}
          radiusX={Math.max(1, shape.width / 2)}
          radiusY={Math.max(1, shape.height / 2)}
          stroke={shape.color}
          strokeWidth={shape.strokeWidth}
        />
      );
    }

    if (shape.type === 'arrow') {
      return (
        <Arrow
          {...commonProps}
          ref={(node) => !isDraft && registerNode(shape.id, node)}
          x={shape.x}
          y={shape.y}
          points={[0, 0, shape.endX ?? 0, shape.endY ?? 0]}
          stroke={shape.color}
          fill={shape.color}
          strokeWidth={shape.strokeWidth}
          pointerLength={Math.max(12, shape.strokeWidth * 3)}
          pointerWidth={Math.max(10, shape.strokeWidth * 2.5)}
          lineCap="round"
          lineJoin="round"
          hitStrokeWidth={18}
        />
      );
    }

    return (
      <Line
        {...commonProps}
        ref={(node) => !isDraft && registerNode(shape.id, node)}
        x={shape.x}
        y={shape.y}
        points={[0, 0, shape.endX ?? 0, shape.endY ?? 0]}
        stroke={shape.color}
        strokeWidth={shape.strokeWidth}
        lineCap="round"
        lineJoin="round"
        hitStrokeWidth={18}
      />
    );
  };

  const renderStroke = (stroke: StrokeItem) => {
    if (stroke.tool === 'neon') {
      return (
        <Fragment key={stroke.id}>
          <Line
            points={stroke.points}
            stroke={stroke.color}
            strokeWidth={stroke.strokeWidth * 2.4}
            opacity={0.35}
            tension={0.35}
            lineCap="round"
            lineJoin="round"
            perfectDrawEnabled={false}
          />
          <Line
            points={stroke.points}
            stroke="#ffffff"
            strokeWidth={Math.max(1.5, stroke.strokeWidth * 0.62)}
            opacity={0.96}
            tension={0.35}
            lineCap="round"
            lineJoin="round"
            perfectDrawEnabled={false}
          />
        </Fragment>
      );
    }

    if (stroke.tool === 'calligraphy') {
      return (
        <Shape
          key={stroke.id}
          listening={false}
          perfectDrawEnabled={false}
          opacity={stroke.opacity}
          sceneFunc={(ctx) => {
            const pts = stroke.points;
            if (pts.length < 4) return;
            ctx.strokeStyle = stroke.color;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (let i = 2; i < pts.length; i += 2) {
              const segIdx = i / 2;
              const w =
                stroke.widths && stroke.widths[segIdx] !== undefined
                  ? stroke.widths[segIdx]
                  : stroke.strokeWidth;
              ctx.beginPath();
              ctx.lineWidth = w;
              ctx.moveTo(pts[i - 2], pts[i - 1]);
              ctx.lineTo(pts[i], pts[i + 1]);
              ctx.stroke();
            }
          }}
        />
      );
    }

    if (stroke.tool === 'rainbow') {
      return (
        <Shape
          key={stroke.id}
          listening={false}
          perfectDrawEnabled={false}
          opacity={stroke.opacity}
          sceneFunc={(ctx) => {
            const pts = stroke.points;
            if (pts.length < 4) return;
            ctx.lineWidth = stroke.strokeWidth;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            if (pts.length === 4) {
              const grad = ctx.createLinearGradient(pts[0], pts[1], pts[2], pts[3]);
              grad.addColorStop(0, '#ef4444');
              grad.addColorStop(0.17, '#f97316');
              grad.addColorStop(0.33, '#facc15');
              grad.addColorStop(0.5, '#22c55e');
              grad.addColorStop(0.67, '#06b6d4');
              grad.addColorStop(0.83, '#3b82f6');
              grad.addColorStop(1, '#a855f7');
              ctx.beginPath();
              ctx.strokeStyle = grad;
              ctx.moveTo(pts[0], pts[1]);
              ctx.lineTo(pts[2], pts[3]);
              ctx.stroke();
              return;
            }
            for (let i = 2; i < pts.length; i += 2) {
              const hue = (i * 4.5) % 360;
              ctx.beginPath();
              ctx.strokeStyle = `hsl(${hue}, 95%, 56%)`;
              ctx.moveTo(pts[i - 2], pts[i - 1]);
              ctx.lineTo(pts[i], pts[i + 1]);
              ctx.stroke();
            }
          }}
        />
      );
    }

    if (stroke.tool === 'dashed') {
      return (
        <Line
          key={stroke.id}
          points={stroke.points}
          stroke={stroke.color}
          strokeWidth={stroke.strokeWidth}
          opacity={stroke.opacity}
          dash={[Math.max(8, stroke.strokeWidth * 2.6), Math.max(6, stroke.strokeWidth * 1.8)]}
          tension={0.3}
          lineCap="round"
          lineJoin="round"
          perfectDrawEnabled={false}
        />
      );
    }

    return (
      <Line
        key={stroke.id}
        points={stroke.points}
        stroke={stroke.color}
        strokeWidth={stroke.strokeWidth}
        opacity={stroke.opacity}
        tension={0.35}
        lineCap={stroke.tool === 'highlighter' ? 'butt' : 'round'}
        lineJoin="round"
        perfectDrawEnabled={false}
        globalCompositeOperation={
          stroke.tool === 'eraser' ? 'destination-out' : 'source-over'
        }
      />
    );
  };

  const cursorClass = isClickThrough
    ? canSelectUnlocked
      ? 'cursor-move'
      : 'cursor-default'
    : tool === 'select'
      ? 'cursor-default'
      : tool === 'eraser'
        ? 'cursor-cell'
        : tool === 'text'
          ? 'cursor-text'
          : 'cursor-crosshair';

  const allStrokes = draftStroke ? [...documentData.strokes, draftStroke] : documentData.strokes;
  const stageInteractive = !isClickThrough || canSelectUnlocked;

  return (
    <>
      <div
        className={`fixed inset-0 z-10 ${cursorClass} ${
          stageInteractive ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <Stage
          ref={stageRef}
          width={viewport.width}
          height={viewport.height}
          onMouseDown={handlePointerDown}
          onMouseMove={handlePointerMove}
          onMouseUp={handlePointerUp}
          onTouchStart={handlePointerDown}
          onTouchMove={handlePointerMove}
          onTouchEnd={handlePointerUp}
        >
          {/* Layer 1: Board background, Media (Images/GIFs), Shapes, Texts & Step Stamps */}
          <Layer>
            {boardMode !== 'transparent' && (
              <Rect
                id="__snow_board_bg__"
                x={0}
                y={0}
                width={viewport.width}
                height={viewport.height}
                fill={boardMode === 'whiteboard' ? '#f8fafc' : '#0f172a'}
                listening={false}
              />
            )}

            {documentData.mediaItems.map((item) => {
              const mediaInteractive =
                canEditSelection || (canSelectUnlocked && unlockedMediaId === item.id);
              const handleDbl =
                canSelectUnlocked && unlockedMediaId === item.id
                  ? () => onUnlockMedia(null)
                  : undefined;

              return item.kind === 'gif' ? (
                <GifKonvaImage
                  key={item.id}
                  item={item}
                  interactive={mediaInteractive}
                  onSelect={() => onSelect({ kind: 'media', id: item.id })}
                  onDblClick={handleDbl}
                  onChange={(patch) => onUpdateMediaItem(item.id, patch)}
                  onTransformOrDrag={syncSelectionBounds}
                  registerNode={registerNode}
                />
              ) : (
                <ImageKonvaNode
                  key={item.id}
                  item={item}
                  interactive={mediaInteractive}
                  onSelect={() => onSelect({ kind: 'media', id: item.id })}
                  onDblClick={handleDbl}
                  onChange={(patch) => onUpdateMediaItem(item.id, patch)}
                  onTransformOrDrag={syncSelectionBounds}
                  registerNode={registerNode}
                />
              );
            })}

            {documentData.shapes.map((shape) => renderShape(shape, false))}
            {draftShape ? renderShape(draftShape, true) : null}

            {documentData.texts.map((item) => {
              const selectText = () => onSelect({ kind: 'text', id: item.id });
              return (
                <Text
                  key={item.id}
                  id={item.id}
                  ref={(node) => registerNode(item.id, node)}
                  text={item.text}
                  visible={editingText?.id !== item.id}
                  x={item.x}
                  y={item.y}
                  fontSize={item.fontSize}
                  fontFamily="Inter, 'Segoe UI', system-ui, sans-serif"
                  fontStyle="bold"
                  fill={item.color}
                  stroke={boardMode === 'whiteboard' ? 'rgba(255,255,255,0.65)' : 'rgba(15,23,42,0.72)'}
                  strokeWidth={0.8}
                  rotation={item.rotation}
                  scaleX={item.scaleX}
                  scaleY={item.scaleY}
                  opacity={item.opacity}
                  draggable={canEditSelection}
                  listening={canEditSelection}
                  onMouseDown={selectText}
                  onTouchStart={selectText}
                  onClick={selectText}
                  onTap={selectText}
                  onDblClick={() => {
                    if (!canEditSelection) return;
                    setEditingText({
                      id: item.id,
                      x: item.x,
                      y: item.y,
                      value: item.text,
                      color: item.color,
                      fontSize: item.fontSize,
                    });
                  }}
                  onDragMove={syncSelectionBounds}
                  onTransform={syncSelectionBounds}
                  onDragEnd={(e) => {
                    onUpdateText(item.id, { x: e.target.x(), y: e.target.y() });
                  }}
                  onTransformEnd={(e) => {
                    const node = e.target;
                    const sx = node.scaleX();
                    const sy = node.scaleY();
                    node.scaleX(1);
                    node.scaleY(1);
                    onUpdateText(item.id, {
                      x: node.x(),
                      y: node.y(),
                      fontSize: Math.max(12, Math.min(144, Math.round(item.fontSize * Math.abs((sx + sy) / 2)))),
                      rotation: node.rotation(),
                      scaleX: 1,
                      scaleY: 1,
                    });
                  }}
                />
              );
            })}

            {documentData.steps.map((item) => {
              const selectStep = () => onSelect({ kind: 'step', id: item.id });
              return (
                <Group
                  key={item.id}
                  id={item.id}
                  ref={(node) => registerNode(item.id, node)}
                  x={item.x}
                  y={item.y}
                  opacity={item.opacity}
                  draggable={canEditSelection}
                  listening={canEditSelection}
                  onMouseDown={selectStep}
                  onTouchStart={selectStep}
                  onClick={selectStep}
                  onTap={selectStep}
                  onDragMove={syncSelectionBounds}
                  onTransform={syncSelectionBounds}
                  onDragEnd={(e) => {
                    onUpdateStepStamp(item.id, { x: e.target.x(), y: e.target.y() });
                  }}
                  onTransformEnd={(e) => {
                    const node = e.target;
                    const sx = node.scaleX();
                    const sy = node.scaleY();
                    const nextRadius = Math.max(
                      12,
                      Math.min(48, Math.round(item.radius * ((Math.abs(sx) + Math.abs(sy)) / 2))),
                    );
                    node.scaleX(1);
                    node.scaleY(1);
                    node.rotation(0);
                    onUpdateStepStamp(item.id, {
                      x: node.x(),
                      y: node.y(),
                      radius: nextRadius,
                    });
                  }}
                >
                  <Circle
                    radius={item.radius}
                    fill={item.color}
                    stroke="#ffffff"
                    strokeWidth={2.5}
                    shadowColor="rgba(15,23,42,0.45)"
                    shadowBlur={6}
                  />
                  <Text
                    text={String(item.number)}
                    x={-item.radius}
                    y={-item.radius * 0.42}
                    width={item.radius * 2}
                    align="center"
                    fontSize={Math.round(item.radius * 0.95)}
                    fontStyle="bold"
                    fontFamily="Inter, 'Segoe UI', system-ui, sans-serif"
                    fill="#ffffff"
                  />
                </Group>
              );
            })}
          </Layer>

          {/* Layer 2: Persistent Freehand Strokes (no hit graph for lower RAM) */}
          <Layer listening={false} hitGraphEnabled={false}>
            {allStrokes.map(renderStroke)}
          </Layer>

          {/* Layer 3: Selection Transformer Handles (hidden during PNG export) */}
          <Layer ref={transformerLayerRef}>
            <Transformer
              ref={transformerRef}
              rotateEnabled={selection?.kind !== 'step'}
              rotateAnchorOffset={28}
              flipEnabled={false}
              keepRatio={selection?.kind === 'step'}
              borderStroke="#38bdf8"
              borderStrokeWidth={1.75}
              anchorStroke="#0284c7"
              anchorFill="#ffffff"
              anchorSize={9}
              anchorCornerRadius={3}
              boundBoxFunc={(oldBox, newBox) => {
                if (selectedIsLineLikeRef.current) {
                  if (Math.hypot(newBox.width, newBox.height) < 18) {
                    return oldBox;
                  }
                  return newBox;
                }
                if (Math.abs(newBox.width) < 18 || Math.abs(newBox.height) < 18) {
                  return oldBox;
                }
                return newBox;
              }}
            />
          </Layer>
        </Stage>
      </div>

      {/* Ephemeral Laser / Fading Ink Canvas (sibling outside z-10 stacking context) */}
      {hasActiveLaser && (
        <canvas
          ref={laserCanvasRef}
          className="pointer-events-none fixed inset-0 z-20"
          aria-hidden="true"
        />
      )}

      {/* Inline floating text input for Text tool (sibling above toolbar z-40) */}
      {editingText && (
        <input
          ref={textInputRef}
          data-snow-ui="true"
          type="text"
          value={editingText.value}
          onChange={(e) =>
            setEditingText((prev) => (prev ? { ...prev, value: e.target.value } : null))
          }
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
              e.preventDefault();
              commitInlineText();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              textCommittedRef.current = true;
              setEditingText(null);
            }
          }}
          onBlur={commitInlineText}
          placeholder="Metin yaz ve Enter..."
          className="snow-panel-elevated fixed z-50 rounded-xl px-3 py-1.5 font-bold outline-none"
          style={{
            left: `${Math.max(12, Math.min(window.innerWidth - 260, editingText.x))}px`,
            top: `${Math.max(12, Math.min(window.innerHeight - 52, editingText.y))}px`,
            minWidth: '220px',
            fontSize: `${Math.min(32, Math.max(14, editingText.fontSize))}px`,
            color: editingText.color,
          }}
        />
      )}
    </>
  );
}
