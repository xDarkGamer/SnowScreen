import { useCallback, useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import {
  Arrow,
  Ellipse,
  Layer,
  Line,
  Rect,
  Stage,
  Transformer,
} from 'react-konva';
import type {
  CanvasDocument,
  MediaItem,
  SelectionTarget,
  ShapeItem,
  StrokeItem,
  ToolType,
} from '../types/canvas';
import { createId } from '../utils/id';
import { GifKonvaImage } from './GifKonvaImage';
import { ImageKonvaNode } from './ImageKonvaNode';

export interface SelectionBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SnowCanvasProps {
  stageRef: React.MutableRefObject<Konva.Stage | null>;
  transformerLayerRef: React.MutableRefObject<Konva.Layer | null>;
  documentData: CanvasDocument;
  tool: ToolType;
  color: string;
  strokeWidth: number;
  isClickThrough: boolean;
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget) => void;
  onSelectionBoundsChange: (bounds: SelectionBounds | null) => void;
  onAddStroke: (stroke: StrokeItem) => void;
  onAddShape: (shape: ShapeItem) => void;
  onUpdateShape: (id: string, patch: Partial<ShapeItem>) => void;
  onUpdateMediaItem: (id: string, patch: Partial<MediaItem>) => void;
}

const FREEHAND_TOOLS = new Set<ToolType>(['pen', 'highlighter', 'eraser']);
const SHAPE_TOOLS = new Set<ToolType>(['arrow', 'rect', 'circle', 'line']);
const MIN_POINT_DISTANCE_PX = 1.8;

export function SnowCanvas({
  stageRef,
  transformerLayerRef,
  documentData,
  tool,
  color,
  strokeWidth,
  isClickThrough,
  selection,
  onSelect,
  onSelectionBoundsChange,
  onAddStroke,
  onAddShape,
  onUpdateShape,
  onUpdateMediaItem,
}: SnowCanvasProps) {
  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));

  const [draftStroke, setDraftStroke] = useState<StrokeItem | null>(null);
  const [draftShape, setDraftShape] = useState<ShapeItem | null>(null);

  const isDrawingRef = useRef(false);
  const draftStrokeRef = useRef<StrokeItem | null>(null);
  const draftShapeRef = useRef<ShapeItem | null>(null);
  const shapeOriginRef = useRef<{ x: number; y: number } | null>(null);

  const nodeMapRef = useRef<Map<string, Konva.Node>>(new Map());
  const transformerRef = useRef<Konva.Transformer | null>(null);

  const strokesRef = useRef(documentData.strokes);
  strokesRef.current = documentData.strokes;

  const selectedShape =
    selection?.kind === 'shape'
      ? documentData.shapes.find((s) => s.id === selection.id) ?? null
      : null;
  const selectedIsLineLikeRef = useRef(false);
  selectedIsLineLikeRef.current =
    selectedShape?.type === 'line' || selectedShape?.type === 'arrow';

  useEffect(() => {
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const registerNode = useCallback((id: string, node: Konva.Node | null) => {
    if (node) {
      nodeMapRef.current.set(id, node);
    } else {
      nodeMapRef.current.delete(id);
    }
  }, []);

  const syncSelectionBounds = useCallback(() => {
    if (!selection || isClickThrough) {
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
  }, [isClickThrough, onSelectionBoundsChange, selection]);

  const commitActiveDraft = useCallback(() => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    shapeOriginRef.current = null;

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
  }, [onAddShape, onAddStroke]);

  const commitActiveDraftRef = useRef(commitActiveDraft);
  commitActiveDraftRef.current = commitActiveDraft;

  // Finish drawing cleanly even if pointer leaves the stage or window loses focus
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

  // Commit or clear any active draft when switching tool or entering Click-Through mid-draw
  useEffect(() => {
    if (isDrawingRef.current) {
      commitActiveDraftRef.current();
    }
  }, [isClickThrough, tool]);

  // Attach Konva Transformer to the selected node
  useEffect(() => {
    const tr = transformerRef.current;
    if (!tr) return;

    if (!selection || isClickThrough || tool !== 'select') {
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
    isClickThrough,
    onSelectionBoundsChange,
    selection,
    syncSelectionBounds,
    tool,
  ]);

  const handlePointerDown = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (isClickThrough) return;
    // Ignore right-click / middle-click on mouse events
    if ('button' in e.evt && e.evt.button !== 0) return;

    const stage = e.target.getStage();
    if (!stage) return;
    const pos = stage.getPointerPosition();
    if (!pos) return;

    if (tool === 'select') {
      if (e.target === stage) {
        onSelect(null);
      }
      return;
    }

    if (selection) {
      onSelect(null);
    }

    if (FREEHAND_TOOLS.has(tool)) {
      isDrawingRef.current = true;
      const isHighlighter = tool === 'highlighter';
      const isEraser = tool === 'eraser';
      const nextStroke: StrokeItem = {
        id: createId('stroke'),
        tool: tool as StrokeItem['tool'],
        points: [pos.x, pos.y, pos.x + 0.1, pos.y + 0.1],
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

    const currentStroke = draftStrokeRef.current;
    if (currentStroke) {
      const pts = currentStroke.points;
      const lastX = pts[pts.length - 2];
      const lastY = pts[pts.length - 1];
      if (Math.hypot(pos.x - lastX, pos.y - lastY) < MIN_POINT_DISTANCE_PX) {
        return;
      }
      const nextStroke: StrokeItem = {
        ...currentStroke,
        points: [...pts, pos.x, pos.y],
      };
      draftStrokeRef.current = nextStroke;
      setDraftStroke(nextStroke);
      return;
    }

    const currentShape = draftShapeRef.current;
    const origin = shapeOriginRef.current;
    if (currentShape && origin) {
      const isShift = Boolean('shiftKey' in e.evt && e.evt.shiftKey);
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

  const interactiveItems = !isClickThrough && tool === 'select';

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
      draggable: !isDraft && interactiveItems,
      listening: !isDraft && interactiveItems,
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
          // Bake scale into line/arrow endpoints so stroke width and arrowhead never distort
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

  const cursorClass = isClickThrough
    ? 'cursor-default'
    : tool === 'select'
      ? 'cursor-default'
      : tool === 'eraser'
        ? 'cursor-cell'
        : 'cursor-crosshair';

  const allStrokes = draftStroke ? [...documentData.strokes, draftStroke] : documentData.strokes;

  return (
    <div
      className={`fixed inset-0 z-10 ${cursorClass} ${isClickThrough ? 'pointer-events-none' : 'pointer-events-auto'}`}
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
        {/* Layer 1: Loaded Images & Animated GIFs */}
        <Layer>
          {documentData.mediaItems.map((item) =>
            item.kind === 'gif' ? (
              <GifKonvaImage
                key={item.id}
                item={item}
                interactive={interactiveItems}
                onSelect={() => onSelect({ kind: 'media', id: item.id })}
                onChange={(patch) => onUpdateMediaItem(item.id, patch)}
                onTransformOrDrag={syncSelectionBounds}
                registerNode={registerNode}
              />
            ) : (
              <ImageKonvaNode
                key={item.id}
                item={item}
                interactive={interactiveItems}
                onSelect={() => onSelect({ kind: 'media', id: item.id })}
                onChange={(patch) => onUpdateMediaItem(item.id, patch)}
                onTransformOrDrag={syncSelectionBounds}
                registerNode={registerNode}
              />
            ),
          )}
        </Layer>

        {/* Layer 2: Vector Shapes (Arrow, Rect, Circle, Line) */}
        <Layer>
          {documentData.shapes.map((shape) => renderShape(shape, false))}
          {draftShape ? renderShape(draftShape, true) : null}
        </Layer>

        {/* Layer 3: Freehand Strokes (Pen, Highlighter, Eraser isolated via destination-out) */}
        <Layer listening={false}>
          {allStrokes.map((stroke) => (
            <Line
              key={stroke.id}
              points={stroke.points}
              stroke={stroke.color}
              strokeWidth={stroke.strokeWidth}
              opacity={stroke.opacity}
              tension={0.35}
              lineCap="round"
              lineJoin="round"
              globalCompositeOperation={
                stroke.tool === 'eraser' ? 'destination-out' : 'source-over'
              }
            />
          ))}
        </Layer>

        {/* Layer 4: Selection Transformer Handles (hidden during PNG export) */}
        <Layer ref={transformerLayerRef}>
          <Transformer
            ref={transformerRef}
            rotateEnabled
            flipEnabled={false}
            keepRatio={false}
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
  );
}
