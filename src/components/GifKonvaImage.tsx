import { useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import { Image as KonvaImage } from 'react-konva';
import type { GifMediaItem } from '../types/canvas';
import {
  decodeGifDataUrl,
  releaseGifDataUrl,
  retainGifDataUrl,
  type DecodedGif,
} from '../utils/gifDecoder';

interface GifKonvaImageProps {
  item: GifMediaItem;
  interactive: boolean;
  onSelect: () => void;
  onDblClick?: () => void;
  onChange: (patch: Partial<GifMediaItem>) => void;
  onTransformOrDrag?: () => void;
  registerNode: (id: string, node: Konva.Node | null) => void;
}

/**
 * Renders a GIF parsed by gifuct-js directly onto a Konva Image node using
 * a dedicated requestAnimationFrame loop that halts completely when paused.
 */
export function GifKonvaImage({
  item,
  interactive,
  onSelect,
  onDblClick,
  onChange,
  onTransformOrDrag,
  registerNode,
}: GifKonvaImageProps) {
  const [decoded, setDecoded] = useState<DecodedGif | null>(null);
  const nodeRef = useRef<Konva.Image | null>(null);
  const frameIndexRef = useRef<number>(0);
  const elapsedRef = useRef<number>(0);
  const speedRef = useRef<number>(item.speed);

  speedRef.current = item.speed;

  useEffect(() => {
    let active = true;
    retainGifDataUrl(item.dataUrl);
    decodeGifDataUrl(item.dataUrl)
      .then((gif) => {
        if (!active) return;
        frameIndexRef.current = 0;
        elapsedRef.current = 0;
        setDecoded(gif);
      })
      .catch((err) => {
        console.error('[SnowScreen] GIF decode error:', err);
      });

    return () => {
      active = false;
      releaseGifDataUrl(item.dataUrl);
    };
  }, [item.dataUrl]);

  useEffect(() => {
    if (!decoded || decoded.frames.length === 0) return;

    const totalFrames = decoded.frames.length;
    const safeIdx = frameIndexRef.current % totalFrames;
    frameIndexRef.current = safeIdx;

    const node = nodeRef.current;
    if (node) {
      node.image(decoded.frames[safeIdx].canvas);
      node.getLayer()?.batchDraw();
    }

    if (!item.isPlaying || totalFrames === 1) return;

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(now - lastTs, 250);
      lastTs = now;

      const clampedSpeed = Math.max(0.25, Math.min(4, speedRef.current));
      elapsedRef.current += dt * clampedSpeed;

      let currentFrame = decoded.frames[frameIndexRef.current % totalFrames];
      let advanced = false;

      let steps = 0;
      while (elapsedRef.current >= currentFrame.delayMs && steps < 8) {
        elapsedRef.current -= currentFrame.delayMs;
        frameIndexRef.current = (frameIndexRef.current + 1) % totalFrames;
        currentFrame = decoded.frames[frameIndexRef.current];
        advanced = true;
        steps += 1;
      }
      if (steps >= 8) {
        elapsedRef.current = 0;
      }

      if (advanced && nodeRef.current) {
        nodeRef.current.image(currentFrame.canvas);
        nodeRef.current.getLayer()?.batchDraw();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [decoded, item.isPlaying]);

  const initialFrameCanvas =
    decoded && decoded.frames.length > 0
      ? decoded.frames[frameIndexRef.current % decoded.frames.length].canvas
      : undefined;

  return (
    <KonvaImage
      ref={(node) => {
        nodeRef.current = node;
        registerNode(item.id, node);
      }}
      id={item.id}
      image={initialFrameCanvas}
      x={item.x}
      y={item.y}
      width={item.width}
      height={item.height}
      rotation={item.rotation}
      scaleX={item.scaleX}
      scaleY={item.scaleY}
      opacity={item.opacity}
      draggable={interactive}
      listening={interactive}
      onMouseDown={onSelect}
      onTouchStart={onSelect}
      onClick={onSelect}
      onTap={onSelect}
      onDblClick={onDblClick}
      onDblTap={onDblClick}
      onDragMove={onTransformOrDrag}
      onTransform={onTransformOrDrag}
      onDragEnd={(e) => {
        onChange({
          x: e.target.x(),
          y: e.target.y(),
        });
      }}
      onTransformEnd={(e) => {
        const node = e.target;
        const nextScaleX = node.scaleX();
        const nextScaleY = node.scaleY();
        const nextWidth = Math.max(24, node.width() * Math.abs(nextScaleX));
        const nextHeight = Math.max(24, node.height() * Math.abs(nextScaleY));
        node.scaleX(1);
        node.scaleY(1);
        onChange({
          x: node.x(),
          y: node.y(),
          width: nextWidth,
          height: nextHeight,
          rotation: node.rotation(),
          scaleX: 1,
          scaleY: 1,
        });
      }}
    />
  );
}
