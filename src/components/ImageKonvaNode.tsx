import { useEffect, useState } from 'react';
import type Konva from 'konva';
import { Image as KonvaImage } from 'react-konva';
import type { ImageMediaItem } from '../types/canvas';

interface ImageKonvaNodeProps {
  item: ImageMediaItem;
  interactive: boolean;
  onSelect: () => void;
  onDblClick?: () => void;
  onChange: (patch: Partial<ImageMediaItem>) => void;
  onTransformOrDrag?: () => void;
  registerNode: (id: string, node: Konva.Node | null) => void;
}

export function ImageKonvaNode({
  item,
  interactive,
  onSelect,
  onDblClick,
  onChange,
  onTransformOrDrag,
  registerNode,
}: ImageKonvaNodeProps) {
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    let active = true;
    const img = new window.Image();
    img.onload = () => {
      if (active) setImageEl(img);
    };
    img.src = item.dataUrl;
    return () => {
      active = false;
    };
  }, [item.dataUrl]);

  return (
    <KonvaImage
      ref={(node) => registerNode(item.id, node)}
      id={item.id}
      image={imageEl ?? undefined}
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
