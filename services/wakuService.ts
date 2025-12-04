import { WakuMessage, PeerInfo, LogEntry } from '../types';
import { FLEET_PEERS } from '../constants';

type LogCallback = (log: LogEntry) => void;

export class WakuService {
  private node: any = null;
  private static instance: WakuService;
  private unsubscribe: (() => void) | null = null;
  private logCallbacks: LogCallback[] = [];
  
  // Track secondary subscription for Signal Channel
  private signalUnsubscribe: (() => void) | null = null;

  private constructor() {}

  public static getInstance(): WakuService {
    if (!WakuService.instance) {
      WakuService.instance = new WakuService();
    }
    return WakuService.instance;
  }

  // --- Logging System ---
  public onLog(callback: LogCallback) {
      this.logCallbacks.push(callback);
  }

  public log(message: string, level: 'info' | 'warn' | 'error' | 'success' = 'info') {
      const entry: LogEntry = {
          id: Math.random().toString(36).substring(7),
          timestamp: new Date(),
          level,
          message
      };
      
      const style = level === 'error' ? 'color: red' : level === 'success' ? 'color: #00ff41' : 'color: gray';
      console.log(`%c[Waku] ${message}`, style);

      this.logCallbacks.forEach(cb => cb(entry));
  }

  private async waitForSDK(): Promise<void> {
    if (window.WakuSDK) return;
    
    this.log("Waiting for SDK to load...", 'info');
    const maxAttempts = 100;
    for (let i = 0; i < maxAttempts; i++) {
        if ((window as any).WakuSDKLoadError) {
            throw new Error((window as any).WakuSDKLoadError);
        }

        if (window.WakuSDK) {
            this.log("SDK Loaded successfully", 'success');
            return;
        }
        await new Promise(resolve => setTimeout(resolve, 200));
    }
    throw new Error("Waku SDK failed to load from CDN.");
  }

  public async init(): Promise<void> {
    if (this.node) return;

    await this.waitForSDK();
    
    if (!window.WakuSDK.createLightNode) {
        this.log("SDK integrity check failed", 'error');
        throw new Error("Waku SDK loaded but 'createLightNode' is missing.");
    }

    try {
        this.log("Initializing Light Node...", 'info');
        this.node = await window.WakuSDK.createLightNode({ defaultBootstrap: true });
        
        this.log("Starting Node...", 'info');
        await this.node.start();
        
        this.log("Node started. Discovering peers...", 'info');
        
        // We primarily wait for Filter to get the live feed up fast
        const essentialProtocols = [
          window.WakuSDK.Protocols?.Filter
        ].filter(p => !!p);

        if (essentialProtocols.length > 0) {
            try {
                // Wait up to 5 seconds for a Filter peer
                await this.wait(window.WakuSDK.waitForRemotePeer(this.node, essentialProtocols), 5000);
                this.log("Initial Peer Discovery Complete", 'success');
            } catch (e) {
                this.log("Discovery timeout. Auto-dialing Fleet Nodes...", 'warn');
                try {
                    await this.dialPeers(FLEET_PEERS);
                } catch (dialErr) {
                    this.log("Auto-fallback failed. Continuing in restricted mode.", 'error');
                }
            }
        }

    } catch (e: any) {
        this.log(`Initialization Error: ${e.message}`, 'error');
        throw e;
    }
  }

  public async restart(): Promise<void> {
      this.log("Initiating Node Restart sequence...", 'warn');
      if (this.node) {
          try {
              await this.node.stop();
              this.log("Previous node instance stopped.", 'info');
          } catch (e) {
              console.warn("Error stopping node:", e);
          }
          this.node = null;
      }
      this.unsubscribe = null;
      if (this.signalUnsubscribe) {
        try { await this.signalUnsubscribe(); } catch(e) {}
        this.signalUnsubscribe = null;
      }
      await this.init();
      this.log("Node Restart Complete.", 'success');
  }

  private wait(promise: Promise<any>, ms: number): Promise<any> {
      return new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("Operation timed out")), ms);
          promise
            .then(res => {
                clearTimeout(timer);
                resolve(res);
            })
            .catch(err => {
                clearTimeout(timer);
                reject(err);
            });
      });
  }

  public async getPeers(): Promise<PeerInfo[]> {
    if (!this.node) return [];
    
    const peers = await this.node.libp2p.peerStore.all();
    const connections = this.node.libp2p.getConnections();
    
    return peers.map((p: any) => {
        const id = p.id.toString();
        const isConnected = connections.some((c: any) => c.remotePeer.toString() === id);
        
        let ip = null;
        if (p.addresses && p.addresses.length > 0) {
            const addr = p.addresses.find((a: any) => a.multiaddr.toString().includes('/ip4/'));
            if (addr) {
                const parts = addr.multiaddr.toString().split('/');
                const ipIndex = parts.indexOf('ip4');
                if (ipIndex !== -1 && parts[ipIndex + 1]) {
                    ip = parts[ipIndex + 1];
                }
            }
        }

        return {
            id,
            connected: isConnected,
            protocols: p.protocols || [],
            ip: ip
        };
    });
  }

  public async dialPeer(multiaddr: string): Promise<string | null> {
      const isLocalhost = multiaddr ? (multiaddr.includes("127.0.0.1") || multiaddr.includes("localhost")) : false;
      try {
        if (!this.node) throw new Error("Node not initialized");
        if (!multiaddr) throw new Error("Multiaddr required");
        
        // PRE-VALIDATION: Check for WebSocket tags to prevent SDK uncaught errors
        if (!multiaddr.includes("/ws") && !multiaddr.includes("/wss")) {
            const msg = "Invalid Address: Missing '/ws' or '/wss'. Browser nodes require WebSockets.";
            this.log(`Dial Failed: ${msg}`, 'error');
            return null;
        }

        this.log(`Dialing peer: ${multiaddr}`, 'info');
        
        // Increased to 20s to handle busy VPS handshakes or network lag
        const connection = await this.wait(this.node.dial(multiaddr), 20000) as any;
        this.log(`Connection Established: ${multiaddr}`, 'success');
        
        if (connection && connection.remotePeer) {
            return connection.remotePeer.toString();
        }
        return null;
      } catch (e: any) {
          let errorMsg = e.message || "Unknown error";
          if (errorMsg.includes("timed out") || errorMsg.includes("aborted")) {
              if (multiaddr.includes("ngrok")) {
                   errorMsg = "Ngrok Blocked: You must click the 'Open Tunnel' button to visit the site and accept cookies first.";
              } else {
                   errorMsg = "Connection Timed Out. Check Firewall (Port 8000) or Mixed Content.";
              }
          }
          if ((e.code === "ERR_NO_VALID_ADDRESSES" || errorMsg.includes("no valid addresses"))) {
               if (isLocalhost) {
                   errorMsg = "Local connection failed. Ensure Docker container is running.";
               } else {
                   errorMsg = "Security Block: HTTPS cannot connect to insecure VPS IP. SOLUTION: Run 'ngrok http 8000' on VPS and use the generated https domain.";
               }
          }
          if (errorMsg.includes("No ws multiaddr found")) {
               errorMsg = "Invalid Address: Missing '/ws' or '/wss'. Browser nodes require WebSockets.";
          }

          this.log(`Dial Failed: ${errorMsg}`, 'error');
          // Don't rethrow for known network errors to keep console clean
          return null;
      }
  }

  public async dialPeers(multiaddrs: string[]): Promise<void> {
      if (!this.node) throw new Error("Node not initialized");
      this.log(`Boosting Signal: Dialing ${multiaddrs.length} fleet nodes...`, 'info');
      
      const promises = multiaddrs.map(addr => this.dialPeer(addr));
      
      await Promise.allSettled(promises);
      this.log(`Signal Boost Sequence Complete`, 'info');
  }

  public checkTopic(topic: string): string {
    if (!topic || typeof topic !== 'string') throw new Error("Topic must be a string");
    const trimmed = topic.trim();
    const looseRegex = /^\/[a-zA-Z0-9_\-.\/]+$/;

    if (!looseRegex.test(trimmed)) {
        throw new Error("Invalid content topic format. Must start with /");
    }
    return trimmed;
  }

  private createDecoderSafe(topic: string): any {
      try {
          return window.WakuSDK.createDecoder(topic);
      } catch (e: any) {
          throw new Error(`SDK rejected topic '${topic}': ${e.message}`);
      }
  }

  public async subscribe(topic: string, callback: (msg: WakuMessage) => void): Promise<void> {
      if (!this.node) throw new Error("Waku node not initialized");

      const sanitizedTopic = this.checkTopic(topic);

      if (this.unsubscribe) {
          if (typeof this.unsubscribe === 'function') {
              try { await this.unsubscribe(); } catch (e) {}
          }
          this.unsubscribe = null;
      }

      this.log(`Subscribing to ${sanitizedTopic}`, 'info');
      const decoder = this.createDecoderSafe(sanitizedTopic);
      
      const internalCallback = (wakuMsg: any) => {
        try {
            const msg = this.processIncomingMessage(wakuMsg, 'local');
            if (msg) callback(msg);
        } catch(e) {}
      };

      try {
        const subscription = await this.node.filter.subscribe([decoder], internalCallback);
        if (typeof subscription === 'function') {
            this.unsubscribe = subscription;
            this.log(`Subscription active: ${sanitizedTopic}`, 'success');
        }
      } catch (e: any) {
        this.log(`Subscription failed: ${e.message}`, 'error');
        throw e;
      }
  }

  // Allow secondary subscriptions (e.g. for Signal channel)
  public async subscribeSecondary(topic: string, callback: (msg: WakuMessage) => void): Promise<void> {
    if (!this.node) return;
    const sanitized = this.checkTopic(topic);

    if (this.signalUnsubscribe) {
        try { await this.signalUnsubscribe(); } catch(e) {}
        this.signalUnsubscribe = null;
    }

    const decoder = this.createDecoderSafe(sanitized);
    const internalCallback = (wakuMsg: any) => {
        try {
            const msg = this.processIncomingMessage(wakuMsg, 'local');
            if (msg) callback(msg);
        } catch(e) {}
    };

    try {
        const sub = await this.node.filter.subscribe([decoder], internalCallback);
        if (typeof sub === 'function') {
            this.signalUnsubscribe = sub;
            this.log(`Signal Link Established: ${sanitized}`, 'success');
        }
    } catch(e) {}
  }

  public async queryHistory(
      topic: string, 
      startTime: Date, 
      endTime: Date, 
      onMessage: (msg: WakuMessage) => void,
      specificPeerId?: string 
  ): Promise<void> {
    if (!this.node) return;
    const sanitizedTopic = this.checkTopic(topic);
    
    let connectedStorePeers: any[] = [];
    for (let i = 0; i < 50; i++) { 
        const peers = await this.node.libp2p.peerStore.all();
        const connections = this.node.libp2p.getConnections();
        connectedStorePeers = peers.filter((p: any) => 
            connections.some((c: any) => c.remotePeer.toString() === p.id.toString()) &&
            (p.protocols.some((pr: string) => pr.includes('/store/')))
        );
        if (connectedStorePeers.length > 0 || specificPeerId) break;
        await new Promise(r => setTimeout(r, 100));
    }

    if (connectedStorePeers.length === 0 && !specificPeerId) {
         this.log("No Store-capable peers. Attempting auto-boost...", 'warn');
         try { await this.dialPeers(FLEET_PEERS); } catch(e) {}
    }

    const decoder = this.createDecoderSafe(sanitizedTopic);
    let pageSize = 10; 
    let retries = 0;
    const maxRetries = 3;

    while (retries < maxRetries) {
        try {
            let queryOptions: any = {
                timeFilter: { startTime, endTime },
                pageDirection: 'backward',
                pageSize: pageSize
            };

            if (specificPeerId) {
                queryOptions.peerId = specificPeerId;
                this.log(`Targeting Hydra Peer: ${specificPeerId.substring(0,8)}...`, 'info');
            }

            if (this.node.store.queryWithOrderedCallback) {
                await this.node.store.queryWithOrderedCallback(
                    [decoder],
                    (wakuMsg: any) => {
                        try {
                            if (!wakuMsg) return;
                            const msg = this.processIncomingMessage(wakuMsg, 'remote');
                            if (msg) onMessage(msg);
                        } catch(e) {}
                    },
                    queryOptions
                );
                this.log(`Query batch success (${pageSize} items/page)`, 'success');
                return;
            } else {
                 throw new Error("Legacy SDK not supported for deep queries");
            }
        } catch (e: any) {
            retries++;
            if (e.message && e.message.includes("No peers")) {
                this.log(`Query failed: No peers available`, 'error');
                return;
            }
            if (e.message && (e.message.includes("300") || e.message.includes("memory"))) {
                 this.log(`Server overloaded (300). Retrying with minimal page size...`, 'warn');
                 pageSize = 3; 
            } else {
                 this.log(`Query attempt ${retries} failed: ${e.message}`, 'warn');
                 pageSize = Math.floor(pageSize / 2);
                 if (pageSize < 3) pageSize = 3;
            }
            await new Promise(r => setTimeout(r, 1500));
        }
    }
    this.log("History query exhausted all retries.", 'error');
  }

  private processIncomingMessage(wakuMsg: any, source: 'local' | 'remote'): WakuMessage | null {
      if (!wakuMsg) return null;
      if (!wakuMsg.payload) wakuMsg.payload = new Uint8Array([]);

      if (!(wakuMsg.payload instanceof Uint8Array)) {
          wakuMsg.payload = new Uint8Array(Object.values(wakuMsg.payload));
      }

      let msgTime = new Date();
      if (wakuMsg.timestamp) {
          if (typeof wakuMsg.timestamp === 'bigint') {
               const nanos = wakuMsg.timestamp;
               const millis = Number(nanos / 1000000n);
               msgTime = new Date(millis);
          } else if (typeof wakuMsg.timestamp === 'number') {
              if (wakuMsg.timestamp > 10000000000000) {
                  msgTime = new Date(wakuMsg.timestamp / 1000000);
              } else {
                  msgTime = new Date(wakuMsg.timestamp);
              }
          }
      }
      
      let hash = "";
      try {
          if (wakuMsg.hash) {
              if (wakuMsg.hash instanceof Uint8Array) {
                  hash = "0x" + this.bufferToHex(wakuMsg.hash);
              } else {
                  hash = String(wakuMsg.hash);
              }
          } else {
              const timestampBytes = new TextEncoder().encode(msgTime.getTime().toString());
              const compositeKey = new Uint8Array(wakuMsg.payload.length + timestampBytes.length);
              compositeKey.set(wakuMsg.payload);
              compositeKey.set(timestampBytes, wakuMsg.payload.length);
              
              hash = "0x" + this.bufferToHex(compositeKey).substring(0, 16);
          }
      } catch (e) {
          hash = "0x" + Math.random().toString(36).substring(2, 16);
      }

      return {
          id: hash + "-" + Math.random().toString(36).substr(2, 5),
          timestamp: msgTime,
          contentTopic: wakuMsg.contentTopic || "",
          payload: wakuMsg.payload,
          hash: hash,
          source: source
      };
  }

  public async sendMessage(topic: string, text: string): Promise<void> {
    if (!this.node) throw new Error("Node not ready");
    const sanitizedTopic = this.checkTopic(topic);
    
    // Only log if not chatty
    if (!topic.includes("/room-")) this.log(`Broadcasting...`, 'info');
    
    const encoder = window.WakuSDK.createEncoder({ contentTopic: sanitizedTopic });
    const payload = new TextEncoder().encode(text);
    
    let attempts = 0;
    while (attempts < 3) {
        try {
            const res = await this.node.lightPush.send(encoder, { payload });
            if (res && res.failures && res.failures.length > 0) throw new Error("Peer rejected push");
            if (!topic.includes("/room-")) this.log(`Broadcast confirmed`, 'success');
            return;
        } catch(e: any) {
            attempts++;
            await new Promise(r => setTimeout(r, 800 * attempts));
        }
    }
    throw new Error("Broadcast failed after retries");
  }

  public bufferToHex(buffer: Uint8Array): string {
    if (!buffer) return '';
    return Array.from(new Uint8Array(buffer)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  public tryDecodeText(buffer: Uint8Array): string | null {
      if (!buffer) return null;
      try {
          const text = new TextDecoder().decode(buffer);
          // eslint-disable-next-line no-control-regex
          if (/^[\x20-\x7E]*$/.test(text)) return text;
          return null;
      } catch (e) { return null; }
  }
  
  public getPayloadStats(buffer: Uint8Array) {
      if (!buffer || buffer.length === 0) return { entropy: 0, isEncrypted: false };
      const frequencies = new Array(256).fill(0);
      for (let i = 0; i < buffer.length; i++) frequencies[buffer[i]]++;
      let entropy = 0;
      for (let i = 0; i < 256; i++) {
          if (frequencies[i] > 0) {
              const p = frequencies[i] / buffer.length;
              entropy -= p * Math.log2(p);
          }
      }
      return { entropy, isEncrypted: entropy > 7.0 };
  }

  public detectContentType(buffer: Uint8Array): 'json' | 'image' | 'text' | 'unknown' {
      if (!buffer || buffer.length < 4) return 'unknown';

      if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
          return 'image';
      }
      if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
          return 'image';
      }
      
      const text = this.tryDecodeText(buffer);
      if (text) {
          if ((text.startsWith('{') || text.startsWith('[')) && (text.endsWith('}') || text.endsWith(']'))) {
              try {
                  JSON.parse(text);
                  return 'json';
              } catch (e) {}
          }
          return 'text';
      }

      return 'unknown';
  }

  public getProtocolInfo(topic: string, buffer: Uint8Array) {
    let name = "UNKNOWN";
    let details = "";
    let extractedContent = null;
    const text = this.tryDecodeText(buffer);
    
    // 0. Uplink Signal (GetWakud)
    if (topic.includes("/getwakud/") && topic.includes("/signal/")) {
        name = "UPLINK SIGNAL";
        if (text) {
            try {
                const json = JSON.parse(text);
                if (json.type === 'SIGNAL_REQ') details = `KNOCK: ${json.room}`;
                else if (json.type === 'SIGNAL_ACK') details = `PERMIT: ${json.room}`;
                else details = "Unknown Signal";
            } catch(e) { details = "Raw Signal Data"; }
        }
        return { name, details, type: 'signal', extractedContent: null };
    }

    // 0b. Signed Messages
    if (text && text.includes('"signature"') && text.includes('"address"')) {
        try {
            const json = JSON.parse(text);
            if (json.signature && json.address) {
                return { 
                    name: "SIGNED_MESSAGE", 
                    details: `Verified Sender: ${json.address.substring(0,6)}...${json.address.substring(38)}`, 
                    type: 'signed',
                    extractedContent: json.content
                };
            }
        } catch(e) {}
    }

    // 1. Status App
    if (topic.includes("/status/") || topic.includes("/waku/2/rs/16/") || topic.includes("rs_16")) {
        name = "STATUS_APP";
        if (topic.includes("account_profile")) details = "Profile Update";
        else if (topic.includes("contacts")) details = "Contact Sync";
        else if (topic.includes("community_messages")) details = "Public Message";
        else if (topic.includes("896")) details = "Control Shard";
        else details = "Encrypted Data";
        return { name, details, type: 'status', extractedContent };
    }

    // 2. WalletConnect
    if (topic.includes("/waku/2/wc/") || topic.includes("/wc/")) {
        name = "WALLET_CONNECT";
        if (text && text.includes("jsonrpc")) {
            try {
                const json = JSON.parse(text);
                if (json.method) details = `RPC: ${json.method}`;
                else if (json.result) details = "RPC Response";
                else details = "Session Data";
            } catch(e) { details = "Encrypted Payload"; }
        }
        return { name, details, type: 'wc', extractedContent };
    }

    // 3. Toy Chat
    if (topic.includes("toychat")) {
        name = "TOY_CHAT";
        details = "Plaintext Message";
        return { name, details, type: 'chat', extractedContent };
    }

    return null;
  }
}
