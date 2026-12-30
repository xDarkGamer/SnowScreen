export interface SaveFilePayload {
  defaultFileName: string;
  filters: Array<{ name: string; extensions: string[] }>;
  content: string;
  encoding: 'base64-data-url' | 'utf8';
}

export interface SaveFileResult {
  canceled: boolean;
  filePath?: string;
  error?: string;
}

export interface OpenProjectResult {
  canceled: boolean;
  filePath?: string;
  content?: string;
  error?: string;
}

export interface CaptureDesktopResult {
  ok: boolean;
  dataUrl?: string;
  width?: number;
  height?: number;
  error?: string;
}

export interface InitialState {
  isClickThrough: boolean;
  isOverlayVisible: boolean;
  platform: string;
  bounds: { x: number; y: number; width: number; height: number };
}

export interface SnowAPI {
  getInitialState: () => Promise<InitialState>;
  setClickThrough: (enabled: boolean) => Promise<boolean>;
  toggleClickThrough: () => Promise<boolean>;
  toggleVisibility: () => Promise<boolean>;
  setUiHover: (hovering: boolean) => void;
  quitApp: () => void;
  saveFile: (payload: SaveFilePayload) => Promise<SaveFileResult>;
  openProject: () => Promise<OpenProjectResult>;
  captureDesktop: () => Promise<CaptureDesktopResult>;
  onModeChanged: (callback: (isClickThrough: boolean) => void) => () => void;
  onVisibilityChanged: (callback: (isVisible: boolean) => void) => () => void;
  onGlobalClearCanvas: (callback: () => void) => () => void;
}

declare global {
  interface Window {
    snowAPI?: SnowAPI;
  }
}

export {};
