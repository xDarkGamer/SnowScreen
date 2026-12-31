import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

export interface UiRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MediaRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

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

export interface OpenMediaFileEntry {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface OpenMediaFilesResult {
  canceled: boolean;
  files?: OpenMediaFileEntry[];
  skipped?: string[];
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

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function subscribe<T>(eventName: string, callback: (payload: T) => void): () => void {
  if (!isTauriRuntime()) {
    return () => {};
  }
  let active = true;
  let unlistenFn: (() => void) | null = null;
  listen<T>(eventName, (event) => {
    if (active) callback(event.payload);
  })
    .then((fn) => {
      if (active) {
        unlistenFn = fn;
      } else {
        fn();
      }
    })
    .catch((err) => {
      console.warn(`[SnowScreen] Failed to subscribe to ${eventName}:`, err);
    });

  return () => {
    active = false;
    if (unlistenFn) {
      unlistenFn();
      unlistenFn = null;
    }
  };
}

export const desktopBridge = {
  isNative: (): boolean => isTauriRuntime(),

  getInitialState: (): Promise<InitialState> =>
    invoke<InitialState>('get_initial_state'),

  revealWindow: (): void => {
    if (!isTauriRuntime()) return;
    void invoke('reveal_window').catch(() => {});
  },

  setClickThrough: (enabled: boolean): Promise<boolean> => {
    if (!isTauriRuntime()) return Promise.resolve(enabled);
    return invoke<boolean>('set_click_through', { enabled });
  },

  toggleClickThrough: (): Promise<boolean> => {
    if (!isTauriRuntime()) return Promise.resolve(false);
    return invoke<boolean>('toggle_click_through');
  },

  toggleVisibility: (): Promise<boolean> => {
    if (!isTauriRuntime()) return Promise.resolve(true);
    return invoke<boolean>('toggle_visibility');
  },

  setUiRects: (rects: UiRect[]): void => {
    if (!isTauriRuntime()) return;
    void invoke('set_ui_rects', { rects }).catch(() => {});
  },

  setMediaRects: (rects: MediaRect[]): void => {
    if (!isTauriRuntime()) return;
    void invoke('set_media_rects', { rects }).catch(() => {});
  },

  setUiInteractionLock: (locked: boolean): void => {
    if (!isTauriRuntime()) return;
    void invoke('set_ui_interaction_lock', { locked }).catch(() => {});
  },

  pingPointerCheck: (): void => {
    if (!isTauriRuntime()) return;
    void invoke('ping_pointer_check').catch(() => {});
  },

  setSpotlightTracking: (enabled: boolean): void => {
    if (!isTauriRuntime()) return;
    void invoke('set_spotlight_tracking', { enabled }).catch(() => {});
  },

  quitApp: (): void => {
    if (!isTauriRuntime()) return;
    void invoke('quit_app').catch(() => {});
  },

  openMediaFiles: (): Promise<OpenMediaFilesResult> =>
    invoke<OpenMediaFilesResult>('open_media_files'),

  saveFile: (payload: SaveFilePayload): Promise<SaveFileResult> =>
    invoke<SaveFileResult>('save_file', { payload }),

  openProject: (): Promise<OpenProjectResult> =>
    invoke<OpenProjectResult>('open_project'),

  captureDesktop: (): Promise<CaptureDesktopResult> =>
    invoke<CaptureDesktopResult>('capture_desktop'),

  onModeChanged: (callback: (isClickThrough: boolean) => void): (() => void) =>
    subscribe<boolean>('mode-changed', callback),

  onVisibilityChanged: (callback: (isVisible: boolean) => void): (() => void) =>
    subscribe<boolean>('visibility-changed', callback),

  onGlobalClearCanvas: (callback: () => void): (() => void) =>
    subscribe<void>('global-clear-canvas', () => callback()),

  onSecondInstancePing: (callback: () => void): (() => void) =>
    subscribe<void>('second-instance-ping', () => callback()),

  onMediaDoubleClicked: (callback: (mediaId: string) => void): (() => void) =>
    subscribe<string>('media-double-clicked', callback),

  onCursorMoved: (callback: (pos: { x: number; y: number }) => void): (() => void) =>
    subscribe<{ x: number; y: number }>('cursor-moved', callback),

  onOutsideClick: (callback: () => void): (() => void) =>
    subscribe<void>('outside-click', () => callback()),
};
