import { contextBridge, ipcRenderer } from 'electron';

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

const snowAPI = {
  getInitialState: (): Promise<InitialState> => ipcRenderer.invoke('get-initial-state'),

  setClickThrough: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke('set-click-through', enabled),

  toggleClickThrough: (): Promise<boolean> => ipcRenderer.invoke('toggle-click-through'),

  toggleVisibility: (): Promise<boolean> => ipcRenderer.invoke('toggle-visibility'),

  setUiHover: (hovering: boolean): void => {
    ipcRenderer.send('ui-hover-changed', hovering);
  },

  quitApp: (): void => {
    ipcRenderer.send('quit-app');
  },

  saveFile: (payload: SaveFilePayload): Promise<SaveFileResult> =>
    ipcRenderer.invoke('save-file', payload),

  openProject: (): Promise<OpenProjectResult> => ipcRenderer.invoke('open-project'),

  captureDesktop: (): Promise<CaptureDesktopResult> => ipcRenderer.invoke('capture-desktop'),

  onModeChanged: (callback: (isClickThrough: boolean) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, isClickThrough: boolean) => {
      callback(isClickThrough);
    };
    ipcRenderer.on('mode-changed', listener);
    return () => ipcRenderer.removeListener('mode-changed', listener);
  },

  onVisibilityChanged: (callback: (isVisible: boolean) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, isVisible: boolean) => {
      callback(isVisible);
    };
    ipcRenderer.on('visibility-changed', listener);
    return () => ipcRenderer.removeListener('visibility-changed', listener);
  },

  onGlobalClearCanvas: (callback: () => void): (() => void) => {
    const listener = () => callback();
    ipcRenderer.on('global-clear-canvas', listener);
    return () => ipcRenderer.removeListener('global-clear-canvas', listener);
  },
};

contextBridge.exposeInMainWorld('snowAPI', snowAPI);
