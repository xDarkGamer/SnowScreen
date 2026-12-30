import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Camera,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  Eraser,
  EyeOff,
  FolderOpen,
  GripHorizontal,
  Highlighter,
  ImageDown,
  ImagePlus,
  Minus,
  MousePointer2,
  MousePointerClick,
  Palette,
  Pen,
  Power,
  Redo2,
  Save,
  Snowflake,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import { PRESET_COLORS, type ThemeId, type ToolType } from '../types/canvas';

interface FloatingToolbarProps {
  tool: ToolType;
  color: string;
  strokeWidth: number;
  theme: ThemeId;
  snowfallEnabled: boolean;
  isClickThrough: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSelectTool: (tool: ToolType) => void;
  onChangeColor: (color: string) => void;
  onChangeStrokeWidth: (size: number) => void;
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
  onUiHoverChange: (hovering: boolean) => void;
}

type OpenPopover = 'style' | 'export' | 'theme' | null;

const DRAW_TOOLS: Array<{ id: ToolType; label: string; shortcut: string; icon: typeof Pen }> = [
  { id: 'select', label: 'Seç / Taşı', shortcut: 'V', icon: MousePointer2 },
  { id: 'pen', label: 'Kalem', shortcut: 'P', icon: Pen },
  { id: 'highlighter', label: 'Fosforlu Kalem', shortcut: 'H', icon: Highlighter },
  { id: 'eraser', label: 'Silgi', shortcut: 'E', icon: Eraser },
];

const SHAPE_TOOLS: Array<{ id: ToolType; label: string; icon: typeof Square }> = [
  { id: 'arrow', label: 'Ok', icon: ArrowUpRight },
  { id: 'rect', label: 'Dikdörtgen', icon: Square },
  { id: 'circle', label: 'Daire', icon: Circle },
  { id: 'line', label: 'Çizgi', icon: Minus },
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

export function FloatingToolbar({
  tool,
  color,
  strokeWidth,
  theme,
  snowfallEnabled,
  isClickThrough,
  canUndo,
  canRedo,
  onSelectTool,
  onChangeColor,
  onChangeStrokeWidth,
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
  onUiHoverChange,
}: FloatingToolbarProps) {
  const [position, setPosition] = useState({ x: 18, y: 74 });
  const [collapsed, setCollapsed] = useState(false);
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);

  const draggingRef = useRef(false);
  const dragOffsetRef = useRef({ x: 0, y: 0 });
  const toolbarRef = useRef<HTMLDivElement | null>(null);

  // Keep toolbar inside viewport on window resize
  useEffect(() => {
    const clamp = () => {
      setPosition((prev) => ({
        x: Math.max(8, Math.min(window.innerWidth - 76, prev.x)),
        y: Math.max(8, Math.min(window.innerHeight - 100, prev.y)),
      }));
    };
    window.addEventListener('resize', clamp);
    return () => window.removeEventListener('resize', clamp);
  }, []);

  // Dragging logic for the floating toolbar
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!draggingRef.current) return;
      const width = toolbarRef.current?.offsetWidth ?? 64;
      const height = toolbarRef.current?.offsetHeight ?? 400;
      const nextX = Math.max(8, Math.min(window.innerWidth - width - 8, e.clientX - dragOffsetRef.current.x));
      const nextY = Math.max(8, Math.min(window.innerHeight - height - 8, e.clientY - dragOffsetRef.current.y));
      setPosition({ x: nextX, y: nextY });
    };

    const handleMouseUp = () => {
      draggingRef.current = false;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    draggingRef.current = true;
    dragOffsetRef.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    };
  };

  const popoverSideClass =
    position.x > window.innerWidth / 2 ? 'right-full mr-2.5' : 'left-full ml-2.5';

  const togglePopover = (target: OpenPopover) => {
    setOpenPopover((prev) => (prev === target ? null : target));
  };

  return (
    <div
      ref={toolbarRef}
      className="fixed z-40 select-none"
      style={{ left: `${position.x}px`, top: `${position.y}px` }}
      onMouseEnter={() => onUiHoverChange(true)}
      onMouseLeave={() => onUiHoverChange(false)}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="snow-panel flex w-[58px] flex-col items-center gap-1 rounded-2xl p-1.5">
        {/* Top drag handle + brand snowflake */}
        <div
          onMouseDown={startDrag}
          className="flex w-full cursor-grab flex-col items-center gap-0.5 rounded-xl py-1 active:cursor-grabbing"
          title="Araç çubuğunu sürükle"
        >
          <GripHorizontal className="h-3.5 w-3.5 opacity-60" />
        </div>

        {/* Collapse / Expand toggle */}
        <button
          type="button"
          onClick={() => {
            setCollapsed((c) => !c);
            setOpenPopover(null);
          }}
          className="snow-btn flex h-8 w-full items-center justify-center rounded-xl"
          title={collapsed ? 'Araç Çubuğunu Genişlet' : 'Araç Çubuğunu Küçült'}
        >
          {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>

        {/* Click-through Mode Toggle (always accessible even when collapsed!) */}
        <button
          type="button"
          onClick={onToggleClickThrough}
          className={`flex h-9 w-10 items-center justify-center rounded-xl transition ${
            isClickThrough ? 'snow-btn-active' : 'snow-btn'
          }`}
          title={
            isClickThrough
              ? 'Geçiş Modu Aktif — Çizim Moduna Geç (Ctrl+Shift+D)'
              : 'Çizim Modu Aktif — Geçiş Moduna Geç (Ctrl+Shift+D)'
          }
        >
          <MousePointerClick className="h-4 w-4" />
        </button>

        {!collapsed && (
          <>
            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Drawing tools */}
            {DRAW_TOOLS.map(({ id, label, shortcut, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelectTool(id);
                  if (isClickThrough) onToggleClickThrough();
                }}
                className={`flex h-9 w-10 items-center justify-center rounded-xl ${
                  tool === id && !isClickThrough ? 'snow-btn-active' : 'snow-btn'
                }`}
                title={`${label} (${shortcut})`}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}

            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Shape tools */}
            <div className="grid grid-cols-2 gap-1">
              {SHAPE_TOOLS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onSelectTool(id);
                    if (isClickThrough) onToggleClickThrough();
                  }}
                  className={`flex h-7 w-5 items-center justify-center rounded-lg ${
                    tool === id && !isClickThrough ? 'snow-btn-active' : 'snow-btn'
                  }`}
                  title={label}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>

            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Color & Brush Size Popover Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => togglePopover('style')}
                className={`flex h-9 w-10 flex-col items-center justify-center gap-0.5 rounded-xl ${
                  openPopover === 'style' ? 'snow-btn-active' : 'snow-btn'
                }`}
                title={`Renk ve Kalınlık (${strokeWidth}px)`}
              >
                <span
                  className="h-4 w-4 rounded-full border border-white/80 shadow-sm"
                  style={{ background: color }}
                />
                <span className="text-[9px] font-semibold leading-none opacity-80">
                  {strokeWidth}px
                </span>
              </button>

              {openPopover === 'style' && (
                <div
                  className={`snow-panel-elevated absolute top-0 ${popoverSideClass} w-56 rounded-2xl p-3 text-xs`}
                >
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
                              : 'rgba(148,163,184,0.4)',
                          boxShadow:
                            color.toLowerCase() === swatch.toLowerCase()
                              ? '0 0 0 2px var(--snow-accent)'
                              : 'none',
                        }}
                        title={swatch}
                      />
                    ))}

                    {/* Custom color picker */}
                    <label
                      className="flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-dashed"
                      style={{ borderColor: 'var(--snow-border-strong)' }}
                      title="Özel Renk Seç"
                    >
                      <input
                        type="color"
                        value={color}
                        onChange={(e) => onChangeColor(e.target.value)}
                        className="h-10 w-10 cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>

                  <div className="snow-divider my-3 h-px w-full" />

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
            </div>

            {/* Image / GIF Import */}
            <button
              type="button"
              onClick={onPickMediaFiles}
              className="snow-btn flex h-9 w-10 items-center justify-center rounded-xl"
              title="Görsel (PNG/JPG/WEBP) veya GIF Ekle (veya sürükle-bırak / Ctrl+V)"
            >
              <ImagePlus className="h-4 w-4" />
            </button>

            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Undo / Redo / Clear */}
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                className="snow-btn flex h-7 w-5 items-center justify-center rounded-lg"
                title="Geri Al (Ctrl+Z)"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                className="snow-btn flex h-7 w-5 items-center justify-center rounded-lg"
                title="İleri Al (Ctrl+Y)"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClearCanvas}
              className="snow-btn snow-btn-danger flex h-8 w-10 items-center justify-center rounded-xl"
              title="Tümünü Temizle (Ctrl+Shift+C)"
            >
              <Trash2 className="h-4 w-4" />
            </button>

            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Save / Export Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => togglePopover('export')}
                className={`flex h-9 w-10 items-center justify-center rounded-xl ${
                  openPopover === 'export' ? 'snow-btn-active' : 'snow-btn'
                }`}
                title="Kaydet ve Dışa Aktar"
              >
                <Download className="h-4 w-4" />
              </button>

              {openPopover === 'export' && (
                <div
                  className={`snow-panel-elevated absolute bottom-0 ${popoverSideClass} flex w-60 flex-col gap-1 rounded-2xl p-2 text-xs`}
                >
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
            </div>

            {/* Theme Selector Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => togglePopover('theme')}
                className={`flex h-9 w-10 items-center justify-center rounded-xl ${
                  openPopover === 'theme' ? 'snow-btn-active' : 'snow-btn'
                }`}
                title="Tema Seç (Frost / Midnight / Neon Cyber)"
              >
                <Palette className="h-4 w-4" />
              </button>

              {openPopover === 'theme' && (
                <div
                  className={`snow-panel-elevated absolute bottom-0 ${popoverSideClass} flex w-56 flex-col gap-1.5 rounded-2xl p-2 text-xs`}
                >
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

            {/* Snowfall Easter Egg Button */}
            <button
              type="button"
              onClick={onToggleSnowfall}
              className={`flex h-9 w-10 items-center justify-center rounded-xl ${
                snowfallEnabled ? 'snow-btn-active' : 'snow-btn'
              }`}
              title={snowfallEnabled ? 'Kar Yağışını Kapat' : 'Kar Yağışı Efekti'}
            >
              <Snowflake className={`h-4 w-4 ${snowfallEnabled ? 'animate-spin' : ''}`} style={{ animationDuration: '8s' }} />
            </button>

            <div className="snow-divider my-0.5 h-px w-8" />

            {/* Hide & Quit */}
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={onToggleVisibility}
                className="snow-btn flex h-7 w-5 items-center justify-center rounded-lg"
                title="Overlay Gizle (Ctrl+Shift+H)"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onQuit}
                className="snow-btn snow-btn-danger flex h-7 w-5 items-center justify-center rounded-lg"
                title="SnowScreen'den Çık"
              >
                <Power className="h-3.5 w-3.5" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
