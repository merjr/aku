
export interface WakuMessage {
  id: string;
  timestamp: Date;
  contentTopic: string;
  payload: Uint8Array;
  hash: string;
  source: 'local' | 'remote';
    parentId?: string;
}

export interface PeerInfo {
  id: string;
  connected: boolean;
  protocols: string[];
  ip?: string | null;
}

export interface WakuStatus {
  isReady: boolean;
  isConnecting: boolean;
  error: string | null;
  peers: PeerInfo[];
}

export type TimeRange = {
  label: string;
  ms: number;
};

export interface LogEntry {
    id: string;
    timestamp: Date;
    level: 'info' | 'warn' | 'error' | 'success';
    message: string;
}

// Start: Waku SDK Window Augmentation
export interface WakuSDKGlobal {
  createLightNode: (options?: any) => Promise<any>;
  createDecoder: (topic: string) => any;
  createEncoder: (options: { contentTopic: string }) => any;
  waitForRemotePeer: (node: any, protocols?: any[]) => Promise<void>;
  Protocols: {
    LightPush: any;
    Filter: any;
    Store: any;
  };
}

declare global {
  interface Window {
    WakuSDK: WakuSDKGlobal;
    WakuSDKLoadError?: string;
    ethereum?: {
        request: (args: { method: string; params?: any[] }) => Promise<any>;
        on: (event: string, handler: (args: any) => void) => void;
    };
  }
}