import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Camera,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  Eraser,
  EyeOff,
  Feather,
  FolderOpen,
  GripHorizontal,
  Hash,
  Highlighter,
  ImageDown,
  ImagePlus,
  LayoutTemplate,
  Minus,
  MousePointer2,
  MousePointerClick,
  Palette,
  Pen,
  PenTool,
  Power,
  Presentation,
  Rainbow,
  Redo2,
  Save,
  Snowflake,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Type,
  Undo2,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  BRUSH_TYPES,
  PRESET_COLORS,
  type BoardMode,
  type BrushType,
  type PresetId,
  type ThemeId,
  type ToolType,
} from '../types/canvas';
import { desktopBridge } from '../utils/desktopBridge';
import { PRESET_CATALOG } from '../utils/presets';

interface FloatingToolbarProps {
  tool: ToolType;
  color: string;
  strokeWidth: number;
  stabilizerEnabled: boolean;
  boardMode: BoardMode;
  spotlightEnabled: boolean;
  activePresetId: PresetId | null;
  theme: ThemeId;
  snowfallEnabled: boolean;
  isClickThrough: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSelectTool: (tool: ToolType) => void;
  onChangeColor: (color: string) => void;
  onChangeStrokeWidth: (size: number) => void;
  onToggleStabilizer: () => void;
  onCycleBoardMode: () => void;
  onToggleSpotlight: () => void;
  onApplyPreset: (presetId: PresetId) => void;
  onClearPreset: () => void;
  onChangeTheme: (theme: ThemeId) => void;
  onToggleSnowfall: () => void;
  onToggleClickThrough: () => void;
  onToggleVisibility: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearCanvas: () => void;
  onPickMediaFiles: () => void;
  onExportTransparentPng: () => void;
  onExportFullScreenshot: () => void;
  onSaveProject: () => void;
  onOpenProject: () => void;
  onQuit: () => void;
}

type OpenPopover = 'brushes' | 'style' | 'presets' | 'export' | 'theme' | null;

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = cleaned[0] + cleaned[0];
    const g = cleaned[1] + cleaned[1];
    const b = cleaned[2] + cleaned[2];
    return `#${r}${g}${b}`.toLowerCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned}`.toLowerCase();
  }
  return null;
}

export function hexToHsl(hexInput: string): HslColor {
  const normalized = normalizeHex(hexInput) ?? '#0ea5e9';
  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l: Math.round(l * 100) };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h = 0;
  if (max === r) {
    h = (g - b) / d + (g < b ? 6 : 0);
  } else if (max === g) {
    h = (b - r) / d + 2;
  } else {
    h = (r - g) / d + 4;
  }
  h /= 6;

  return {
    h: Math.round(h * 360) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex(hInput: number, sInput: number, lInput: number): string {
  const h = ((hInput % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, sInput)) / 100;
  const l = Math.max(0, Math.min(100, lInput)) / 100;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = c; g = x; b = 0;
  } else if (h < 120) {
    r = x; g = c; b = 0;
  } else if (h < 180) {
    r = 0; g = c; b = x;
  } else if (h < 240) {
    r = 0; g = x; b = c;
  } else if (h < 300) {
    r = x; g = 0; b = c;
  } else {
    r = c; g = 0; b = x;
  }

  const toByte = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`.toLowerCase();
}

const BRUSH_OPTIONS: Array<{
  id: BrushType;
  label: string;
  desc: string;
  shortcut: string;
  icon: typeof Pen;
}> = [
  { id: 'pen', label: 'Normal Kalem', desc: 'Pürüzsüz günlük çizim', shortcut: 'P', icon: Pen },
  { id: 'highlighter', label: 'Fosforlu', desc: 'Yarı saydam vurgu', shortcut: 'H', icon: Highlighter },
  { id: 'neon', label: 'Neon Parlama', desc: 'Işıklı çift katman', shortcut: '', icon: Zap },
  { id: 'calligraphy', label: 'Kaligrafi', desc: 'Hıza göre incelip kalınlaşan', shortcut: '', icon: Feather },
  { id: 'dashed', label: 'Kesikli Çizgi', desc: 'Şema & yön belirleme', shortcut: '', icon: Minus },
  { id: 'rainbow', label: 'Gökkuşağı', desc: 'Akıcı renk geçişli fırça', shortcut: '', icon: Rainbow },
  { id: 'laser', label: 'Lazer (Solan)', desc: '2 sn sonra kaybolan vurgu', shortcut: 'F', icon: Wand2 },
];

const SHAPE_TOOLS: Array<{ id: ToolType; label: string; shortcut: string; icon: typeof Square }> = [
  { id: 'arrow', label: 'Ok', shortcut: 'A', icon: ArrowUpRight },
  { id: 'rect', label: 'Dikdörtgen', shortcut: 'R', icon: Square },
  { id: 'circle', label: 'Daire', shortcut: 'O', icon: Circle },
  { id: 'line', label: 'Çizgi', shortcut: 'L', icon: Minus },
];

const THEME_OPTIONS: Array<{ id: ThemeId; name: string; desc: string; swatch: string }> = [
  {
    id: 'frost',
    name: 'Frost',
    desc: 'Buzlu cam & kar beyazı',
    swatch: 'linear-gradient(135deg, #f8fafc 0%, #7dd3fc 100%)',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    desc: 'Minimalist koyu mavi',
    swatch: 'linear-gradient(135deg, #0f172a 0%, #3b82f6 100%)',
  },
  {
    id: 'neon',
    name: 'Neon Cyber',
    desc: 'Mor & camgöbeği neon',
    swatch: 'linear-gradient(135deg, #0b061d 0%, #a855f7 55%, #22d3ee 100%)',
  },
];

function formatClock(date: Date): { hhmm: string; full: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    hhmm: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
    full: date.toLocaleString('tr-TR', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

function CompactClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timeoutId = 0;

    const scheduleNext = () => {
      window.clearTimeout(timeoutId);
      const current = new Date();
      setNow(current);
      const msUntilNextMinute =
        (60 - current.getSeconds()) * 1000 - current.getMilliseconds() + 60;
      timeoutId = window.setTimeout(scheduleNext, Math.max(250, msUntilNextMinute));
    };

    const handleWake = () => {
      if (document.visibilityState !== 'hidden') {
        scheduleNext();
      }
    };

    scheduleNext();
    document.addEventListener('visibilitychange', handleWake);
    window.addEventListener('focus', handleWake);
    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleWake);
      window.removeEventListener('focus', handleWake);
    };
  }, []);

  const { hhmm, full } = formatClock(now);
  return (
    <div
      className="flex w-full items-center justify-center rounded-lg py-0.5 font-mono text-[10px] font-bold tracking-tight"
      style={{
        background: 'var(--snow-surface-subtle)',
        color: 'var(--snow-text)',
      }}
      title={full}
      aria-label={`Saat ${hhmm}`}
    >
      {hhmm}
    </div>
  );
}

function getInitialToolbarPosition() {
  return {
    x: 14,
    y: Math.max(12, Math.min(58, Math.round((window.innerHeight - 560) / 2))),
  };
}

export function FloatingToolbar({
  tool,
  color,
  strokeWidth,
  stabilizerEnabled,
  boardMode,
  spotlightEnabled,
  activePresetId,
  theme,
  snowfallEnabled,
  isClickThrough,
  canUndo,
  canRedo,
  onSelectTool,
  onChangeColor,
  onChangeStrokeWidth,
  onToggleStabilizer,
  onCycleBoardMode,
  onToggleSpotlight,
  onApplyPreset,
  onClearPreset,
  onChangeTheme,
  onToggleSnowfall,
  onToggleClickThrough,
  onToggleVisibility,
  onUndo,
  onRedo,
  onClearCanvas,
  onPickMediaFiles,
  onExportTransparentPng,
  onExportFullScreenshot,
  onSaveProject,
  onOpenProject,
  onQuit,
}: FloatingToolbarProps) {
  const [position, setPosition] = useState(getInitialToolbarPosition);
  const [collapsed, setCollapsed] = useState(false);
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);
  const [popoverAnchorTop, setPopoverAnchorTop] = useState<number>(60);
  const [popoverClampedTop, setPopoverClampedTop] = useState<number>(60);
  const [lastBrush, setLastBrush] = useState<BrushType>('pen');
  const [hsl, setHsl] = useState<HslColor>(() => hexToHsl(color));
  const [hexDraft, setHexDraft] = useState<string>(color.toLowerCase());
  const [viewportDims, setViewportDims] = useState(() => ({
    w: window.innerWidth,
    h: window.innerHeight,
  }));

  const draggingRef = useRef(false);
  const dragPointerIdRef = useRef<number | null>(null);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (BRUSH_TYPES.has(tool as BrushType)) {
      setLastBrush(tool as BrushType);
    }
  }, [tool]);

  useEffect(() => {
    const normalized = normalizeHex(color) ?? '#0ea5e9';
    setHexDraft(normalized);
    setHsl(hexToHsl(normalized));
  }, [color]);

  const clampPosition = () => {
    const width = toolbarRef.current?.offsetWidth ?? 54;
    const height = toolbarRef.current?.offsetHeight ?? (collapsed ? 120 : 545);
    setPosition((prev) => ({
      x: Math.max(8, Math.min(Math.max(8, window.innerWidth - width - 8), prev.x)),
      y: Math.max(8, Math.min(Math.max(8, window.innerHeight - height - 8), prev.y)),
    }));
  };

  useEffect(() => {
    const onResize = () => {
      setViewportDims({ w: window.innerWidth, h: window.innerHeight });
      clampPosition();
    };
    clampPosition();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collapsed]);

  useEffect(() => {
    if (isClickThrough) {
      setOpenPopover(null);
    }
  }, [isClickThrough]);

  useLayoutEffect(() => {
    if (!openPopover || !popoverRef.current) return;
    const popH = popoverRef.current.offsetHeight;
    const maxTop = Math.max(12, window.innerHeight - popH - 12);
    const nextTop = Math.max(12, Math.min(maxTop, Math.round(popoverAnchorTop)));
    if (nextTop !== popoverClampedTop) {
      setPopoverClampedTop(nextTop);
    }
  }, [openPopover, popoverAnchorTop, popoverClampedTop, position, viewportDims]);

  useEffect(() => {
    if (!openPopover) return;

    const handleOutsideMouseDown = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        e.stopPropagation();
        e.preventDefault();
        setOpenPopover(null);
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpenPopover(null);
      }
    };

    const handleBlur = () => {
      setOpenPopover(null);
    };

    const unsubOutside = desktopBridge.onOutsideClick(() => {
      setOpenPopover(null);
    });

    window.addEventListener('mousedown', handleOutsideMouseDown, true);
    window.addEventListener('keydown', handleEscape, true);
    window.addEventListener('blur', handleBlur);
    return () => {
      unsubOutside();
      window.removeEventListener('mousedown', handleOutsideMouseDown, true);
      window.removeEventListener('keydown', handleEscape, true);
      window.removeEventListener('blur', handleBlur);
    };
  }, [openPopover]);

  const startDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    draggingRef.current = true;
    dragPointerIdRef.current = e.pointerId;
    dragOffsetRef.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic event capture errors
    }
  };

  const moveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || dragPointerIdRef.current !== e.pointerId) return;
    const width = toolbarRef.current?.offsetWidth ?? 54;
    const height = toolbarRef.current?.offsetHeight ?? 520;
    const nextX = Math.max(
      8,
      Math.min(Math.max(8, window.innerWidth - width - 8), e.clientX - dragOffsetRef.current.x),
    );
    const nextY = Math.max(
      8,
      Math.min(Math.max(8, window.innerHeight - height - 8), e.clientY - dragOffsetRef.current.y),
    );
    setPosition({ x: nextX, y: nextY });
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragPointerIdRef.current !== e.pointerId) return;
    draggingRef.current = false;
    dragPointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic release errors
    }
  };

  const applyHslChange = (patch: Partial<HslColor>) => {
    const next = { ...hsl, ...patch };
    setHsl(next);
    const hex = hslToHex(next.h, next.s, next.l);
    setHexDraft(hex);
    onChangeColor(hex);
  };

  const handleHexInputChange = (raw: string) => {
    setHexDraft(raw);
    const normalized = normalizeHex(raw);
    if (normalized) {
      setHsl(hexToHsl(normalized));
      onChangeColor(normalized);
    }
  };

  const handleHexInputBlur = () => {
    const normalized = normalizeHex(hexDraft);
    setHexDraft(normalized ?? normalizeHex(color) ?? '#0ea5e9');
  };

  const handleToolClick = (target: ToolType) => {
    setOpenPopover(null);
    if (!isClickThrough && tool === target) {
      onToggleClickThrough();
      return;
    }
    onSelectTool(target);
    if (isClickThrough) {
      onToggleClickThrough();
    }
  };

  const togglePopover = (target: OpenPopover, triggerEl?: HTMLElement | null) => {
    if (openPopover === target) {
      setOpenPopover(null);
      return;
    }
    if (triggerEl) {
      const top = triggerEl.getBoundingClientRect().top;
      setPopoverAnchorTop(top);
      setPopoverClampedTop(Math.max(12, Math.min(window.innerHeight - 120, Math.round(top))));
    }
    setOpenPopover(target);
  };

  const tbRect = toolbarRef.current?.getBoundingClientRect();
  const isRightSide = position.x > viewportDims.w / 2;
  const popoverPaddingClass = isRightSide ? 'pr-2.5' : 'pl-2.5';
  const popoverPositionStyle: React.CSSProperties = isRightSide
    ? {
        right: `${Math.max(0, Math.round(viewportDims.w - (tbRect?.left ?? position.x)))}px`,
        top: `${popoverClampedTop}px`,
      }
    : {
        left: `${Math.max(0, Math.round(tbRect?.right ?? position.x + 54))}px`,
        top: `${popoverClampedTop}px`,
      };

  const isBrushActive = BRUSH_TYPES.has(tool as BrushType);
  const currentBrushMeta =
    BRUSH_OPTIONS.find((b) => b.id === (isBrushActive ? tool : lastBrush)) ?? BRUSH_OPTIONS[0];
  const ActiveBrushIcon = currentBrushMeta.icon;

  return (
    <div
      ref={toolbarRef}
      data-snow-ui="true"
      className="fixed z-40 select-none"
      style={{ left: `${position.x}px`, top: `${position.y}px` }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="snow-panel flex w-[54px] flex-col items-center gap-0.5 rounded-2xl p-1">
        {/* Drag Handle (Pointer Capture for smooth dragging in both modes) */}
        <div
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="flex w-full touch-none cursor-grab flex-col items-center rounded-xl py-0.5 active:cursor-grabbing"
          title="Araç çubuğunu sürükle"
        >
          <GripHorizontal className="h-3.5 w-3.5 opacity-60" />
        </div>

        {/* Compact Live Clock (always visible even when collapsed) */}
        <CompactClock />

        {/* Collapse / Expand toggle */}
        <button
          type="button"
          onClick={() => {
            setCollapsed((c) => !c);
            setOpenPopover(null);
          }}
          className="snow-btn flex h-5 w-full items-center justify-center rounded-lg"
          title={collapsed ? 'Araç Çubuğunu Genişlet' : 'Araç Çubuğunu Küçült'}
        >
          {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
        </button>

        {/* Click-through Mode Toggle */}
        <button
          type="button"
          onClick={onToggleClickThrough}
          className={`relative flex h-7 w-10 items-center justify-center rounded-xl transition ${
            isClickThrough ? 'snow-btn' : 'snow-btn-active'
          }`}
          title={
            isClickThrough
              ? 'Geçiş Modu Aktif — Çizim Moduna Geç (Ctrl+Shift+D)'
              : 'Çizim Modu Aktif — Geçiş Moduna Geç (Esc / Ctrl+Shift+D)'
          }
        >
          {isClickThrough ? (
            <MousePointerClick className="h-4 w-4" style={{ color: '#f59e0b' }} />
          ) : (
            <PenTool className="h-3.5 w-3.5" />
          )}
          <span
            className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full"
            style={{ background: isClickThrough ? '#f59e0b' : '#34d399' }}
          />
        </button>

        {!collapsed && (
          <>
            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Select */}
            <button
              type="button"
              onClick={() => handleToolClick('select')}
              className={`flex h-6 w-10 items-center justify-center rounded-lg ${
                tool === 'select' && !isClickThrough ? 'snow-btn-active' : 'snow-btn'
              }`}
              title="Seç / Taşı (V) — Tekrar tıkla: Geçiş Modu"
            >
              <MousePointer2 className="h-3.5 w-3.5" />
            </button>

            {/* Brushes Popover Trigger (7 brush styles + Stabilizer) */}
            <button
              type="button"
              onClick={(e) => togglePopover('brushes', e.currentTarget)}
              className={`flex h-7 w-10 items-center justify-center rounded-xl ${
                isBrushActive && !isClickThrough
                  ? 'snow-btn-active'
                  : openPopover === 'brushes'
                    ? 'snow-btn-active'
                    : 'snow-btn'
              }`}
              title={`Kalem Türleri — ${currentBrushMeta.label}`}
            >
              <ActiveBrushIcon className="h-3.5 w-3.5" />
            </button>

            {/* Eraser */}
            <button
              type="button"
              onClick={() => handleToolClick('eraser')}
              className={`flex h-6 w-10 items-center justify-center rounded-lg ${
                tool === 'eraser' && !isClickThrough ? 'snow-btn-active' : 'snow-btn'
              }`}
              title="Silgi (E) — Tekrar tıkla: Geçiş Modu"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>

            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Shape tools 2x2 */}
            <div className="grid grid-cols-2 gap-0.5">
              {SHAPE_TOOLS.map(({ id, label, shortcut, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleToolClick(id)}
                  className={`flex h-[22px] w-[21px] items-center justify-center rounded-lg ${
                    tool === id && !isClickThrough ? 'snow-btn-active' : 'snow-btn'
                  }`}
                  title={`${label} (${shortcut}) — Shift ile düzgün · Tekrar tıkla: Geçiş Modu`}
                >
                  <Icon className="h-3 w-3" />
                </button>
              ))}
            </div>

            {/* Text & Step Stamp */}
            <div className="grid grid-cols-2 gap-0.5">
              <button
                type="button"
                onClick={() => handleToolClick('text')}
                className={`flex h-[22px] w-[21px] items-center justify-center rounded-lg ${
                  tool === 'text' && !isClickThrough ? 'snow-btn-active' : 'snow-btn'
                }`}
                title="Metin Ekle (T) — Tekrar tıkla: Geçiş Modu"
              >
                <Type className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => handleToolClick('step')}
                className={`flex h-[22px] w-[21px] items-center justify-center rounded-lg ${
                  tool === 'step' && !isClickThrough ? 'snow-btn-active' : 'snow-btn'
                }`}
                title="Numaralı Adım Rozeti (N) — Tekrar tıkla: Geçiş Modu"
              >
                <Hash className="h-3 w-3" />
              </button>
            </div>

            {/* Presenter Tools: Spotlight & Board Mode */}
            <div className="grid grid-cols-2 gap-0.5">
              <button
                type="button"
                onClick={onToggleSpotlight}
                className={`flex h-[22px] w-[21px] items-center justify-center rounded-lg ${
                  spotlightEnabled ? 'snow-btn-active' : 'snow-btn'
                }`}
                title="Spot Işığı (S) — Tekerlekle boyut"
              >
                <Sun className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={onCycleBoardMode}
                className={`flex h-[22px] w-[21px] items-center justify-center rounded-lg ${
                  boardMode !== 'transparent' ? 'snow-btn-active' : 'snow-btn'
                }`}
                title={`Tahta Modu (B): ${
                  boardMode === 'transparent'
                    ? 'Şeffaf'
                    : boardMode === 'whiteboard'
                      ? 'Beyaz Tahta'
                      : 'Kara Tahta'
                }`}
              >
                <Presentation className="h-3 w-3" />
              </button>
            </div>

            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Color & Brush Size Popover Trigger */}
            <button
              type="button"
              onClick={(e) => togglePopover('style', e.currentTarget)}
              className={`flex h-7 w-10 flex-col items-center justify-center gap-0.5 rounded-xl ${
                openPopover === 'style' ? 'snow-btn-active' : 'snow-btn'
              }`}
              title={`Renk ve Kalınlık (${strokeWidth}px)`}
            >
              <span
                className="h-3.5 w-3.5 rounded-full border border-white/80 shadow-sm"
                style={{ background: color }}
              />
              <span className="text-[8px] font-semibold leading-none opacity-80">
                {strokeWidth}px
              </span>
            </button>

            {/* Image / GIF Import */}
            <button
              type="button"
              onClick={onPickMediaFiles}
              className="snow-btn flex h-6 w-10 items-center justify-center rounded-lg"
              title="Görsel (PNG/JPG/WEBP) veya GIF Ekle (veya sürükle-bırak / Ctrl+V)"
            >
              <ImagePlus className="h-3.5 w-3.5" />
            </button>

            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Undo / Redo / Clear */}
            <div className="grid grid-cols-2 gap-0.5">
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                className="snow-btn flex h-[22px] w-[21px] items-center justify-center rounded-lg"
                title="Geri Al (Ctrl+Z)"
              >
                <Undo2 className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                className="snow-btn flex h-[22px] w-[21px] items-center justify-center rounded-lg"
                title="İleri Al (Ctrl+Y)"
              >
                <Redo2 className="h-3 w-3" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClearCanvas}
              className="snow-btn snow-btn-danger flex h-6 w-10 items-center justify-center rounded-lg"
              title="Tümünü Temizle (Ctrl+Shift+Backspace / odak içi Ctrl+Shift+C)"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Resolution-Aware Scene Presets Popover Trigger */}
            <button
              type="button"
              onClick={(e) => togglePopover('presets', e.currentTarget)}
              className={`flex h-6 w-10 items-center justify-center rounded-lg ${
                openPopover === 'presets' || activePresetId ? 'snow-btn-active' : 'snow-btn'
              }`}
              title="Sahne Presetleri (Yılbaşı, Kış, Cyber, Sakura, Sunum)"
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
            </button>

            {/* Save / Export Popover Trigger */}
            <button
              type="button"
              onClick={(e) => togglePopover('export', e.currentTarget)}
              className={`flex h-6 w-10 items-center justify-center rounded-lg ${
                openPopover === 'export' ? 'snow-btn-active' : 'snow-btn'
              }`}
              title="Kaydet ve Dışa Aktar"
            >
              <Download className="h-3.5 w-3.5" />
            </button>

            {/* Theme Selector Popover Trigger */}
            <button
              type="button"
              onClick={(e) => togglePopover('theme', e.currentTarget)}
              className={`flex h-6 w-10 items-center justify-center rounded-lg ${
                openPopover === 'theme' ? 'snow-btn-active' : 'snow-btn'
              }`}
              title="Tema Seç (Frost / Midnight / Neon Cyber)"
            >
              <Palette className="h-3.5 w-3.5" />
            </button>

            {/* Snowfall Toggle */}
            <button
              type="button"
              onClick={onToggleSnowfall}
              className={`flex h-6 w-10 items-center justify-center rounded-lg ${
                snowfallEnabled ? 'snow-btn-active' : 'snow-btn'
              }`}
              title={snowfallEnabled ? 'Kar Yağışını Kapat' : 'Kar Yağışı Efekti'}
            >
              <Snowflake
                className={`h-3.5 w-3.5 ${snowfallEnabled ? 'animate-spin' : ''}`}
                style={{ animationDuration: '8s' }}
              />
            </button>

            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Hide & Quit */}
            <div className="grid grid-cols-2 gap-0.5">
              <button
                type="button"
                onClick={onToggleVisibility}
                className="snow-btn flex h-[22px] w-[21px] items-center justify-center rounded-lg"
                title="Overlay Gizle (Ctrl+Shift+H)"
              >
                <EyeOff className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={onQuit}
                className="snow-btn snow-btn-danger flex h-[22px] w-[21px] items-center justify-center rounded-lg"
                title="SnowScreen'den Çık"
              >
                <Power className="h-3 w-3" />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Rendered outside .snow-panel so backdrop-filter does not trap position: fixed */}
      {!collapsed && openPopover && (
        <div
          ref={popoverRef}
          data-snow-ui="true"
          className={`fixed z-50 ${popoverPaddingClass}`}
          style={popoverPositionStyle}
        >
          {openPopover === 'brushes' && (
            <div className="snow-panel-elevated snow-scroll flex max-h-[calc(100vh-24px)] w-60 flex-col gap-1 overflow-y-auto rounded-2xl p-2 text-xs">
              <p className="px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider opacity-70">
                Kalem Türleri (7)
              </p>
              {BRUSH_OPTIONS.map(({ id, label, desc, shortcut, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setLastBrush(id);
                    if (!isClickThrough && tool === id) {
                      onToggleClickThrough();
                    } else {
                      onSelectTool(id);
                      if (isClickThrough) onToggleClickThrough();
                    }
                    setOpenPopover(null);
                  }}
                  className={`flex items-center gap-2 rounded-xl px-2 py-1.5 text-left transition ${
                    tool === id && !isClickThrough ? 'snow-btn-active' : 'snow-btn'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{label}</div>
                    <div className="truncate text-[10px] opacity-75">{desc}</div>
                  </div>
                  {shortcut && (
                    <kbd className="rounded bg-black/15 px-1.5 py-0.5 font-mono text-[9px] font-bold">
                      {shortcut}
                    </kbd>
                  )}
                </button>
              ))}
              <div className="snow-divider my-0.5 h-px w-full" />
              <button
                type="button"
                onClick={onToggleStabilizer}
                className={`flex items-center justify-between rounded-xl px-2 py-1.5 text-left text-[11px] font-medium ${
                  stabilizerEnabled ? 'snow-btn-active' : 'snow-btn'
                }`}
              >
                <span>Çizgi Yumuşatma</span>
                <span className="font-mono text-[10px] font-bold">
                  {stabilizerEnabled ? 'AÇIK' : 'KAPALI'}
                </span>
              </button>
            </div>
          )}

          {openPopover === 'style' && (
            <div className="snow-panel-elevated snow-scroll max-h-[calc(100vh-24px)] w-60 overflow-y-auto rounded-2xl p-3 text-xs">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider opacity-75">
                Renk Paleti
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                {PRESET_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => onChangeColor(swatch)}
                    className="h-7 w-7 rounded-lg border transition hover:scale-110"
                    style={{
                      background: swatch,
                      borderColor:
                        color.toLowerCase() === swatch.toLowerCase()
                          ? 'var(--snow-accent)'
                          : 'rgba(148,163,184,0.45)',
                      boxShadow:
                        color.toLowerCase() === swatch.toLowerCase()
                          ? '0 0 0 2px var(--snow-accent)'
                          : 'none',
                    }}
                    title={swatch}
                  />
                ))}
              </div>

              <div className="snow-divider my-2.5 h-px w-full" />

              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider opacity-75">
                  Özel Renk
                </span>
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-4 w-4 rounded border border-white/60 shadow-sm"
                    style={{ background: color }}
                  />
                  <input
                    type="text"
                    value={hexDraft}
                    onChange={(e) => handleHexInputChange(e.target.value)}
                    onBlur={handleHexInputBlur}
                    maxLength={7}
                    aria-label="Hex renk kodu"
                    className="w-[68px] rounded-md border px-1.5 py-0.5 font-mono text-[11px] outline-none"
                    style={{
                      background: 'var(--snow-surface-subtle)',
                      borderColor: 'var(--snow-border)',
                      color: 'var(--snow-text)',
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="flex items-center gap-2">
                  <span className="w-4 text-[10px] font-semibold opacity-70">H</span>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={1}
                    value={hsl.h}
                    onChange={(e) => applyHslChange({ h: Number(e.target.value) })}
                    className="snow-slider flex-1"
                    style={{
                      background:
                        'linear-gradient(to right, #ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899, #ef4444)',
                    }}
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span className="w-4 text-[10px] font-semibold opacity-70">S</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={hsl.s}
                    onChange={(e) => applyHslChange({ s: Number(e.target.value) })}
                    className="snow-slider flex-1"
                    style={{
                      background: `linear-gradient(to right, ${hslToHex(hsl.h, 0, hsl.l)}, ${hslToHex(hsl.h, 100, hsl.l)})`,
                    }}
                  />
                </label>
                <label className="flex items-center gap-2">
                  <span className="w-4 text-[10px] font-semibold opacity-70">L</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={hsl.l}
                    onChange={(e) => applyHslChange({ l: Number(e.target.value) })}
                    className="snow-slider flex-1"
                    style={{
                      background: `linear-gradient(to right, #000000, ${hslToHex(hsl.h, hsl.s, 50)}, #ffffff)`,
                    }}
                  />
                </label>
              </div>

              <div className="snow-divider my-2.5 h-px w-full" />

              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider opacity-75">
                  Fırça Kalınlığı
                </span>
                <span className="font-mono text-[11px] font-semibold">{strokeWidth}px</span>
              </div>
              <div className="mt-2 flex items-center gap-2.5">
                <input
                  type="range"
                  min={1}
                  max={36}
                  step={1}
                  value={strokeWidth}
                  onChange={(e) => onChangeStrokeWidth(Number(e.target.value))}
                  className="snow-slider flex-1"
                />
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/10">
                  <span
                    className="rounded-full"
                    style={{
                      width: `${Math.min(22, Math.max(3, strokeWidth))}px`,
                      height: `${Math.min(22, Math.max(3, strokeWidth))}px`,
                      background: color,
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {openPopover === 'presets' && (
            <div className="snow-panel-elevated snow-scroll flex max-h-[calc(100vh-24px)] w-64 flex-col gap-1.5 overflow-y-auto rounded-2xl p-2.5 text-xs">
              <div className="flex items-center justify-between px-1">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-75">
                  <Sparkles className="h-3.5 w-3.5" />
                  Sahne Presetleri
                </span>
                <span className="rounded-md bg-black/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold opacity-80">
                  {viewportDims.w}×{viewportDims.h}
                </span>
              </div>

              {PRESET_CATALOG.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onApplyPreset(preset.id);
                    setOpenPopover(null);
                  }}
                  className={`flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition ${
                    activePresetId === preset.id ? 'snow-btn-active' : 'snow-btn'
                  }`}
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm shadow-sm"
                    style={{ background: preset.swatch }}
                  >
                    {preset.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{preset.name}</div>
                    <div className="truncate text-[10px] opacity-75">{preset.desc}</div>
                  </div>
                </button>
              ))}

              <div className="snow-divider my-0.5 h-px w-full" />

              <button
                type="button"
                disabled={!activePresetId}
                onClick={() => {
                  onClearPreset();
                  setOpenPopover(null);
                }}
                className="snow-btn snow-btn-danger flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 font-semibold"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Preseti Kaldır</span>
              </button>
            </div>
          )}

          {openPopover === 'export' && (
            <div className="snow-panel-elevated snow-scroll flex max-h-[calc(100vh-24px)] w-60 flex-col gap-1 overflow-y-auto rounded-2xl p-2 text-xs">
              <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider opacity-70">
                Kaydet & Proje
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpenPopover(null);
                  onExportTransparentPng();
                }}
                className="snow-btn flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left font-medium"
              >
                <ImageDown className="h-4 w-4 shrink-0" style={{ color: 'var(--snow-accent)' }} />
                <div>
                  <div>Şeffaf PNG Kaydet</div>
                  <div className="text-[10px] opacity-65">Sadece çizimler ve görseller</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenPopover(null);
                  onExportFullScreenshot();
                }}
                className="snow-btn flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left font-medium"
              >
                <Camera className="h-4 w-4 shrink-0" style={{ color: 'var(--snow-accent)' }} />
                <div>
                  <div>Tam Ekran Görüntüsü</div>
                  <div className="text-[10px] opacity-65">Masaüstü + SnowScreen birleşik</div>
                </div>
              </button>

              <div className="snow-divider my-1 h-px w-full" />

              <button
                type="button"
                onClick={() => {
                  setOpenPopover(null);
                  onSaveProject();
                }}
                className="snow-btn flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left font-medium"
              >
                <Save className="h-4 w-4 shrink-0" style={{ color: 'var(--snow-accent)' }} />
                <div>
                  <div>Proje Kaydet (.snow)</div>
                  <div className="text-[10px] opacity-65">Tüm katmanlar ve GIF hızları</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenPopover(null);
                  onOpenProject();
                }}
                className="snow-btn flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left font-medium"
              >
                <FolderOpen className="h-4 w-4 shrink-0" style={{ color: 'var(--snow-accent)' }} />
                <div>
                  <div>Proje Yükle (.snow)</div>
                  <div className="text-[10px] opacity-65">Kaydedilmiş çalışmayı geri aç</div>
                </div>
              </button>
            </div>
          )}

          {openPopover === 'theme' && (
            <div className="snow-panel-elevated snow-scroll flex max-h-[calc(100vh-24px)] w-56 flex-col gap-1.5 overflow-y-auto rounded-2xl p-2 text-xs">
              <p className="px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider opacity-70">
                Tema
              </p>
              {THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangeTheme(opt.id);
                    setOpenPopover(null);
                  }}
                  className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                    theme === opt.id ? 'snow-btn-active' : 'snow-btn'
                  }`}
                >
                  <span
                    className="h-6 w-6 shrink-0 rounded-lg border border-white/40 shadow-sm"
                    style={{ background: opt.swatch }}
                  />
                  <div>
                    <div className="font-semibold">{opt.name}</div>
                    <div className="text-[10px] opacity-75">{opt.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
