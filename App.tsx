
import React, { useState, useEffect, useRef } from 'react';
import { 
    Activity, Server, Database, Terminal, 
    History, Send, Search, RefreshCw, Feather, Zap, Gauge,
    Link, DownloadCloud, Radio, Globe, Power, Wallet, LogOut, Cpu,
    Lock, Unlock, Key, RadioReceiver
} from 'lucide-react';
import { WakuService } from './services/wakuService';
import LitService from './services/litService';
import { solvePoW, verifyPoW, POW_DIFFICULTY } from './services/powService';
import { WakuMessage, WakuStatus, LogEntry } from './types';
import { DEFAULT_TOPIC, TIME_RANGES, FLEET_PEERS, KNOWN_APP_TOPICS, SIGNAL_TOPIC } from './constants';
import { CypherButton, CypherCard, CypherInput, ErrorBanner } from './components/UI';
import { StatCard } from './components/StatCard';
import { MessageList } from './components/MessageList';
import { RoomManagement } from './components/RoomManagement';
import { SystemLog } from './components/SystemLog';
import { ActivityGraph } from './components/ActivityGraph';

interface UplinkRequest {
    id: string;
    requester: string;
    room: string;
    timestamp: Date;
}

const App: React.FC = () => {
    // State
    const [status, setStatus] = useState<WakuStatus>({
        isReady: false,
        isConnecting: false,
        error: null,
        peers: []
    });
    const [litStatus, setLitStatus] = useState({
        isReady: false,
        error: null,
    });
    
    const [activeTab, setActiveTab] = useState<'live' | 'history'>('live');
    const [liveMessages, setLiveMessages] = useState<WakuMessage[]>([]);
    const [historyMessages, setHistoryMessages] = useState<WakuMessage[]>([]);
    
    // Topic Management
    const [activeTopic, setActiveTopic] = useState(DEFAULT_TOPIC);
    const [topicInput, setTopicInput] = useState(DEFAULT_TOPIC);
    
    // Connection Management
    const [peerInput, setPeerInput] = useState("/ip4/127.0.0.1/tcp/8000/ws");
    const [helperIp, setHelperIp] = useState("");
    const [isDialing, setIsDialing] = useState(false);
    const [hydraNodeId, setHydraNodeId] = useState<string | null>(null);
    
    // Wallet
    const [walletAddress, setWalletAddress] = useState<string | null>(null);
    const [isWalletConnecting, setIsWalletConnecting] = useState(false);
    
    // Uplink (Room) State
    const [uplinkMode, setUplinkMode] = useState<'idle' | 'operator' | 'guest'>('idle');
    const [uplinkRoom, setUplinkRoom] = useState("");
    const [pendingRequests, setPendingRequests] = useState<UplinkRequest[]>([]);
    const [uplinkRoomInput, setUplinkRoomInput] = useState("");
    const [accessControlConditions, setAccessControlConditions] = useState<any[]>([]);
    const [replyingTo, setReplyingTo] = useState<WakuMessage | null>(null);
    
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedRange, setSelectedRange] = useState(TIME_RANGES[0]); 
    const [isLoadingHistory, setIsLoadingHistory] = useState(false);
    const [cliInput, setCliInput] = useState("");
    
    // Logs
    const [systemLogs, setSystemLogs] = useState<LogEntry[]>([]);
    
    // Stats State
    const [networkStats, setNetworkStats] = useState({
        mps: 0,
        kbs: 0
    });

    const waku = WakuService.getInstance();
    const lit = LitService.getInstance();
    const liveMessagesRef = useRef<WakuMessage[]>([]);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    // Load Persistent Settings
    useEffect(() => {
        const savedHelperIp = localStorage.getItem("waku_helper_ip");
        const savedCustomPeer = localStorage.getItem("waku_custom_peer");
        
        if (savedHelperIp) setHelperIp(savedHelperIp);
        if (savedCustomPeer) setPeerInput(savedCustomPeer);
    }, []);

    // Save Persistent Settings
    useEffect(() => {
        localStorage.setItem("waku_helper_ip", helperIp);
        localStorage.setItem("waku_custom_peer", peerInput);
    }, [helperIp, peerInput]);

    // Initialize Waku
    useEffect(() => {
        let peerPollInterval: any;

        const init = async () => {
            setStatus(prev => ({ ...prev, isConnecting: true }));
            
            waku.onLog((log) => {
                setSystemLogs(prev => [...prev.slice(-99), log]);
            });

            try {
                await waku.init();
                const peers = await waku.getPeers();
                
                setStatus({
                    isReady: true,
                    isConnecting: false,
                    error: null,
                    peers: peers
                });

                peerPollInterval = setInterval(async () => {
                    const currentPeers = await waku.getPeers();
                    setStatus(prev => ({
                        ...prev,
                        peers: currentPeers
                    }));
                }, 30000);

            } catch (e: any) {
                setStatus(prev => ({ 
                    ...prev, 
                    isConnecting: false, 
                    error: e.message || "Failed to initialize Waku Network" 
                }));
            }

            try {
                await lit.init();
                setLitStatus({ isReady: true, error: null });
            } catch (e: any) {
                setLitStatus({ isReady: false, error: e.message });
            }
        };

        const timer = setTimeout(init, 1000);
        
        return () => {
            clearTimeout(timer);
            if (peerPollInterval) clearInterval(peerPollInterval);
        };
    }, []);

    // Handle Subscription (Main)
    useEffect(() => {
        if (status.isReady && activeTopic) {
            handleSubscribe(activeTopic);
        }
    }, [activeTopic, status.isReady]);

    // Handle Uplink Signal Listening
    useEffect(() => {
        if (status.isReady && (uplinkMode === 'operator' || uplinkMode === 'guest')) {
            waku.subscribeSecondary(SIGNAL_TOPIC, handleSignalMessage);
        }
    }, [status.isReady, uplinkMode, walletAddress]);

    const handleSignalMessage = (msg: WakuMessage) => {
        const text = waku.tryDecodeText(msg.payload);
        if (!text) return;
        try {
            const data = JSON.parse(text);
            
            // OPERATOR LOGIC: Listen for Requests
            if (uplinkMode === 'operator' && data.type === 'SIGNAL_REQ' && data.room === uplinkRoom) {
                // Don't add if already exists
                setPendingRequests(prev => {
                    if (prev.some(r => r.requester === data.requester)) return prev;
                    waku.log(`UPLINK KNOCK: ${data.requester}`, 'warn');
                    return [...prev, {
                        id: msg.id,
                        requester: data.requester,
                        room: data.room,
                        timestamp: msg.timestamp
                    }];
                });
            }

            // GUEST LOGIC: Listen for Acks
            if (uplinkMode === 'guest' && data.type === 'SIGNAL_ACK' && data.target === walletAddress && data.room === uplinkRoomInput) {
                waku.log(`UPLINK GRANTED: ${data.room}`, 'success');
                const roomTopic = `/getwakud/1/room-${data.room}/proto`;
                setActiveTopic(roomTopic);
                setUplinkRoom(data.room);
                setUplinkMode('guest'); // Confirm guest state
            }
        } catch(e) {}
    };

    // State Cleanup on Topic Change
    useEffect(() => {
        setLiveMessages([]);
        setHistoryMessages([]);
        const key = `waku_history_${activeTopic}`;
        localStorage.removeItem(key);
    }, [activeTopic]);

    // Auto-Heal (Gap Filling) Logic
    useEffect(() => {
        if (!status.isReady || activeTab !== 'live') return;
        const healInterval = setInterval(() => {
            const now = new Date();
            const oneMinuteAgo = new Date(now.getTime() - 60000);
            waku.queryHistory(activeTopic, oneMinuteAgo, now, (msg) => {
                setLiveMessages(prev => {
                    if (prev.some(p => p.hash === msg.hash)) return prev;
                    const merged = [msg, ...prev].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
                    return merged.slice(0, 500);
                });
            }, hydraNodeId || undefined); 
        }, 30000);
        return () => clearInterval(healInterval);
    }, [status.isReady, activeTopic, activeTab, hydraNodeId]);

    // Local Storage: Load History
    useEffect(() => {
        if (activeTab === 'history') {
            setHistoryMessages([]);
            const key = `waku_history_${activeTopic}`;
            try {
                const cached = localStorage.getItem(key);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    const hydrated = parsed.map((m: any) => ({
                        ...m,
                        timestamp: new Date(m.timestamp),
                        payload: new Uint8Array(m.payload)
                    }));
                    setHistoryMessages(hydrated);
                }
            } catch (e) { }
        }
    }, [activeTab, activeTopic]);

    // Local Storage: Save History
    useEffect(() => {
        if (activeTab === 'history' && historyMessages.length > 0) {
            const key = `waku_history_${activeTopic}`;
            try {
                const toSave = historyMessages.slice(0, 500).map(m => ({
                    ...m,
                    payload: Array.from(m.payload)
                }));
                localStorage.setItem(key, JSON.stringify(toSave));
            } catch (e) { }
        }
    }, [historyMessages, activeTab, activeTopic]);

    useEffect(() => {
        liveMessagesRef.current = liveMessages;
    }, [liveMessages]);

    useEffect(() => {
        const interval = setInterval(() => {
            const now = Date.now();
            const timeWindow = 5000;
            const recentMessages = liveMessagesRef.current.filter(m => 
                (now - m.timestamp.getTime()) < timeWindow
            );

            const count = recentMessages.length;
            const bytes = recentMessages.reduce((acc, m) => acc + m.payload.length, 0);

            setNetworkStats({
                mps: parseFloat((count / (timeWindow / 1000)).toFixed(2)),
                kbs: parseFloat((bytes / 1024 / (timeWindow / 1000)).toFixed(2))
            });
        }, 2000);

        return () => clearInterval(interval);
    }, []);

    const handleConnectWallet = async () => {
        if (walletAddress) {
            setWalletAddress(null);
            setUplinkMode('idle');
            setUplinkRoom("");
            waku.log("Wallet Disconnected", 'info');
            return;
        }

        if (!window.ethereum) {
            alert("No crypto wallet found. Please install MetaMask or Rabby.");
            return;
        }
        setIsWalletConnecting(true);
        try {
            const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
            if (accounts.length > 0) {
                setWalletAddress(accounts[0]);
                waku.log(`Wallet Connected: ${accounts[0]}`, 'success');
            }
        } catch (error: any) {
            waku.log(`Wallet connection failed: ${error.message}`, 'error');
        } finally {
            setIsWalletConnecting(false);
        }
    };

    const handleSubscribe = async (newTopic: string) => {
        try {
            await waku.subscribe(newTopic, async (msg) => {
                if (uplinkMode !== 'idle') {
                    try {
                        const decryptedString = await lit.decrypt(waku.tryDecodeText(msg.payload)!, accessControlConditions);
                        const newMsg = {
                            ...msg,
                            payload: new TextEncoder().encode(decryptedString),
                        };
                        setLiveMessages(prev => [newMsg, ...prev].slice(0, 500));
                    } catch (e) {
                        // Not an encrypted message, or not for us
                    }
                } else {
                    const text = waku.tryDecodeText(msg.payload);
                    if (text) {
                        try {
                            const data = JSON.parse(text);
                            if (data.pow) {
                                const isValid = await verifyPoW(data.pow.challenge, data.pow.nonce, POW_DIFFICULTY);
                                if (isValid) {
                                    setLiveMessages(prev => [msg, ...prev].slice(0, 500));
                                }
                            }
                        } catch (e) {
                            // Not a JSON message, or no PoW
                        }
                    }
                }
            });
            setStatus(prev => ({ ...prev, error: null }));
        } catch (e: any) {
            setStatus(prev => ({ ...prev, error: `Subscription failed: ${e.message}` }));
        }
    };

    const handleTopicSubmit = (overrideTopic?: string) => {
        const topicToUse = overrideTopic || topicInput;
        if (topicToUse !== activeTopic) {
            try {
                const cleanTopic = waku.checkTopic(topicToUse);
                setTopicInput(cleanTopic);
                setActiveTopic(cleanTopic);
                setUplinkMode('idle'); // Leave room if manually changing topic
                setStatus(prev => ({ ...prev, error: null }));
            } catch (e: any) {
                alert(`Invalid Topic Format:\n${e.message}`);
            }
        }
    };

    const handleRestart = async () => {
        setStatus(prev => ({ ...prev, isReady: false, isConnecting: true }));
        try {
            await waku.restart();
            const peers = await waku.getPeers();
            setStatus({ isReady: true, isConnecting: false, error: null, peers });
            setHydraNodeId(null); 
            if (activeTopic) handleSubscribe(activeTopic);
        } catch (e: any) {
            setStatus(prev => ({ ...prev, isConnecting: false, error: "Restart Failed: " + e.message }));
        }
    };

    const handlePresetChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const selected = e.target.value;
        if (!selected || selected === 'custom') return;
        setTopicInput(selected);
        setActiveTopic(selected);
        setUplinkMode('idle');
    };

    const handleGenerateMultiaddr = () => {
        if (!helperIp) return;
        let finalIp = helperIp.trim();
        if (finalIp.includes("->")) {
            finalIp = finalIp.split("->")[0].trim();
        }
        finalIp = finalIp.replace("https://", "").replace("http://", "");
        if (finalIp.endsWith("/")) finalIp = finalIp.slice(0, -1);
        
        if (finalIp.includes("ngrok")) {
            const addr = `/dns4/${finalIp}/tcp/443/wss`;
            setPeerInput(addr);
        } else {
            const addr = `/ip4/${finalIp}/tcp/8000/ws`;
            setPeerInput(addr);
        }
    };

    const handleDialPeer = async () => {
        let target = peerInput.trim();
        target = target.replace(/\s/g, '');
        target = target.replace(/\/\//g, '/');
        if (!target.startsWith('/')) target = '/' + target;
        if (target.endsWith('/')) target = target.slice(0, -1);

        if (!target) return;

        if ((target.includes("0.0.0.0") || target.includes("127.0.0.1")) && helperIp) {
            const peerIdMatch = target.match(/\/p2p\/([a-zA-Z0-9]+)/);
            const peerId = peerIdMatch ? peerIdMatch[1] : "";
            
            let cleanHost = helperIp.trim();
            if (cleanHost.includes("->")) cleanHost = cleanHost.split("->")[0].trim();
            cleanHost = cleanHost.replace("https://", "").replace("http://", "").replace(/\/$/, "");
            
            if (cleanHost.includes("ngrok")) {
                 waku.log("Detected Ngrok. Using simplified address without Peer ID for SSL compatibility.", 'info');
                 target = `/dns4/${cleanHost}/tcp/443/wss`;
            } else {
                 waku.log("Detected Local IP in logs. Swapping with Server IP...", 'info');
                 target = `/ip4/${cleanHost}/tcp/8000/ws`;
                 if (peerId) target += `/p2p/${peerId}`;
            }
        }

        if (target.includes("/tcp/9000") || target.includes("/tcp/9001") || target.includes("/tcp/60000")) {
            target = target.replace(/\/tcp\/\d+/, "/tcp/8000/ws");
        }
        if (!target.includes("/ws") && !target.includes("/wss")) {
             if (target.includes("/tcp/")) {
                 target = target.replace(/(\/tcp\/\d+)$/, "$1/ws");
                 target = target.replace(/(\/tcp\/\d+)(\/p2p\/)/, "$1/ws$2");
             }
        }
        
        if (target !== peerInput.trim().replace(/\s/g, '')) {
            waku.log(`Auto-corrected address to: ${target}`, 'info');
            setPeerInput(target);
        }

        setIsDialing(true);
        try {
            const connectedPeerId = await waku.dialPeer(target);
            const peers = await waku.getPeers();
            setStatus(prev => ({...prev, peers}));
            
            if (connectedPeerId) {
                setHydraNodeId(connectedPeerId);
                waku.log(`Hydra Node Locked: ${connectedPeerId.substring(0,8)}... Priority for queries.`, 'success');
            }
        } catch (e: any) {
        } finally {
            setIsDialing(false);
        }
    };

    const handleBoostSignal = async () => {
        setIsDialing(true);
        try {
            await waku.dialPeers(FLEET_PEERS);
            const peers = await waku.getPeers();
            setStatus(prev => ({...prev, peers}));
        } catch (e: any) { } finally {
            setIsDialing(false);
        }
    };

    const handleVerifyMessage = async (msg: WakuMessage) => {
        const updatedLive = liveMessages.map(m => m.id === msg.id ? { ...m, hash: "0x(verifying...)" } : m);
        setLiveMessages(updatedLive);
        try {
            const timeBuffer = 10000;
            const startTime = new Date(msg.timestamp.getTime() - timeBuffer);
            const endTime = new Date(msg.timestamp.getTime() + timeBuffer);
            let found = false;
            await waku.queryHistory(activeTopic, startTime, endTime, (historyMsg) => {
                const isMatch = historyMsg.payload.length === msg.payload.length && 
                                historyMsg.payload.every((val, index) => val === msg.payload[index]);
                if (isMatch) {
                    found = true;
                    setLiveMessages(current => current.map(m => m.id === msg.id ? { ...historyMsg, source: 'local' } : m));
                    waku.log("Message verified on network", 'success');
                }
            }, hydraNodeId || undefined);

            if (!found) {
                 setLiveMessages(current => current.map(m => m.id === msg.id ? { ...m, hash: "0x(pending...)" } : m));
                 waku.log("Verification failed: Message not found in store yet", 'warn');
            }
        } catch (e: any) {
             setLiveMessages(current => current.map(m => m.id === msg.id ? { ...m, hash: "0x(pending...)" } : m));
        }
    };

    const handleClearData = () => {
        if (activeTab === 'live') {
            setLiveMessages([]);
        } else {
            setHistoryMessages([]);
            const key = `waku_history_${activeTopic}`;
            localStorage.removeItem(key);
        }
        waku.log("View cleared", 'info');
    };

    const fetchHistory = async (specificPeerId?: string, isLoadMore = false) => {
        setActiveTab('history');
        setIsLoadingHistory(true);
        const targetPeer = specificPeerId || hydraNodeId || undefined;
        try {
            let endTime = new Date();
            let startTime: Date;
            if (isLoadMore && historyMessages.length > 0) {
                const oldestMsg = historyMessages[historyMessages.length - 1];
                endTime = new Date(oldestMsg.timestamp.getTime() - 1);
                const oneYearMs = 365 * 24 * 3600 * 1000;
                startTime = new Date(endTime.getTime() - oneYearMs);
                waku.log(`Loading deep history before ${endTime.toISOString()}`, 'info');
            } else {
                if (!isLoadMore) setHistoryMessages([]); 
                const oneYearMs = 365 * 24 * 3600 * 1000;
                const rangeMs = selectedRange.ms === 0 ? oneYearMs : selectedRange.ms;
                startTime = new Date(endTime.getTime() - rangeMs);
                waku.log(`Querying timeframe: ${startTime.toISOString()} to ${endTime.toISOString()}`, 'info');
            }
            await waku.queryHistory(activeTopic, startTime, endTime, (msg) => {
                if (!isLoadMore && msg.timestamp < startTime) return;
                setHistoryMessages(prev => {
                    if (prev.some(p => p.hash === msg.hash || p.id === msg.id)) return prev;
                    return [...prev, msg].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
                });
            }, targetPeer);
        } catch (e: any) {
            if (e.message && e.message.includes("Store protocol")) {
                alert("Archive Query Failed: Missing Store Protocol. Try 'BOOST SIGNAL'.");
            } else {
                waku.log(`History Query Error: ${e.message}`, 'error');
            }
        } finally {
            setIsLoadingHistory(false);
        }
    };

    const sendCliMessage = async () => {
        if (!cliInput.trim()) return;
        if (!walletAddress) {
            alert("Must connect wallet to use CLI uplink.");
            return;
        }

        const content = cliInput;
        let finalPayload = content;
        
        try {
            // CLI Uplink is always signed
            const signature = await window.ethereum!.request({
                method: 'personal_sign',
                params: [content, walletAddress]
            });
            const signedObj = {
                content: content,
                signature: signature,
                address: walletAddress,
                timestamp: Date.now(),
                parentId: replyingTo ? replyingTo.id : undefined,
            };
            finalPayload = JSON.stringify(signedObj);
        } catch (e: any) {
            waku.log("Signing cancelled. Aborting transmission.", 'warn');
            return;
        }

        try {
            if (uplinkMode === 'idle') {
                const challenge = `${walletAddress}:${Date.now()}`;
                const nonce = await solvePoW(challenge, POW_DIFFICULTY);
                const powPayload = {
                    ...JSON.parse(finalPayload),
                    pow: {
                        challenge,
                        nonce,
                    },
                };
                finalPayload = JSON.stringify(powPayload);
                await waku.sendMessage(activeTopic, finalPayload);
            } else {
                const { encryptedString } = await lit.encrypt(finalPayload, accessControlConditions);
                await waku.sendMessage(activeTopic, encryptedString);
            }
            setCliInput("");
            
            // Optimistic Update
            const optimisticMsg: WakuMessage = {
                id: Math.random().toString(),
                timestamp: new Date(),
                contentTopic: activeTopic,
                payload: new TextEncoder().encode(finalPayload),
                hash: "0x(pending...)",
                source: 'local',
                parentId: replyingTo ? replyingTo.id : undefined,
            };
            setLiveMessages(prev => [optimisticMsg, ...prev]);
            setReplyingTo(null);
        } catch (e: any) { 
            waku.log(`Transmission Failed: ${e.message}`, 'error');
        }
    };

    // --- Uplink Handlers ---
    const handleCreateUplink = () => {
        if (!uplinkRoomInput) return;
        setUplinkRoom(uplinkRoomInput);
        setUplinkMode('operator');
        // Setup room topic immediately for operator
        const roomTopic = `/getwakud/1/room-${uplinkRoomInput}/proto`;
        setActiveTopic(roomTopic);
        waku.log(`Uplink Established: ${uplinkRoomInput}. Listening for signals...`, 'success');

        const acc = lit.createAccessControlConditions([walletAddress!]);
        setAccessControlConditions(acc);
    };

    const handleScanUplink = async () => {
        if (!uplinkRoomInput) return;
        setUplinkMode('guest'); // Pending state
        waku.log(`Scanning for Uplink: ${uplinkRoomInput}...`, 'info');
        
        // Broadcast Knock
        const reqPayload = JSON.stringify({
            type: 'SIGNAL_REQ',
            room: uplinkRoomInput,
            requester: walletAddress
        });
        
        try {
            await waku.sendMessage(SIGNAL_TOPIC, reqPayload);
            waku.log(`Knock transmitted on Signal Channel. Waiting for Ack...`, 'info');
        } catch(e) {
            waku.log(`Failed to transmit knock.`, 'error');
        }
    };

    const handleReply = (msg: WakuMessage) => {
        setReplyingTo(msg);
    };

    const handleAddAddress = (address: string) => {
        const newAccs = lit.createAccessControlConditions([
            ...accessControlConditions.map((acc: any) => acc.returnValueTest.value),
            address,
        ]);
        setAccessControlConditions(newAccs);
    };

    const handleRemoveAddress = (address: string) => {
        const currentAddresses = accessControlConditions.map((acc: any) => acc.returnValueTest.value);
        if (currentAddresses.length <= 1) {
            alert("Cannot remove the last user from a private room.");
            return;
        }
        const newAccs = lit.createAccessControlConditions(
            currentAddresses.filter((value) => value !== address)
        );
        setAccessControlConditions(newAccs);
    };

    const handleAuthorize = async (req: UplinkRequest) => {
        waku.log(`Authorizing ${req.requester}...`, 'info');
        const ackPayload = JSON.stringify({
            type: 'SIGNAL_ACK',
            room: uplinkRoom,
            target: req.requester,
            operator: walletAddress
        });
        
        try {
            await waku.sendMessage(SIGNAL_TOPIC, ackPayload);
            setPendingRequests(prev => prev.filter(p => p.requester !== req.requester));
            waku.log(`Permit transmitted for ${req.requester}`, 'success');

            const newAccs = lit.createAccessControlConditions([
                ...accessControlConditions.map((acc: any) => acc.returnValueTest.value),
                req.requester,
            ]);
            setAccessControlConditions(newAccs);

        } catch(e) {
            waku.log(`Failed to transmit permit.`, 'error');
        }
    };

    const renderProtocolBadges = (protocols: string[]) => {
        const hasStore = protocols.some(p => p.includes('/store/'));
        const hasFilter = protocols.some(p => p.includes('/filter/'));
        const hasLightPush = protocols.some(p => p.includes('/lightpush/'));
        return (
            <div className="flex gap-1 text-[8px] font-bold">
                {hasStore && <span className="px-1 bg-blue-900 text-blue-300 border border-blue-700" title="Store Protocol">S</span>}
                {hasFilter && <span className="px-1 bg-green-900 text-green-300 border border-green-700" title="Filter Protocol">F</span>}
                {hasLightPush && <span className="px-1 bg-purple-900 text-purple-300 border border-purple-700" title="LightPush Protocol">L</span>}
            </div>
        );
    };

    const sortedPeers = [...status.peers].sort((a, b) => {
        if (hydraNodeId) {
            if (a.id === hydraNodeId) return -1;
            if (b.id === hydraNodeId) return 1;
        }
        if (a.connected === b.connected) return a.id.localeCompare(b.id);
        return a.connected ? -1 : 1;
    });

    const connectedPeersCount = status.peers.filter(p => p.connected).length;
    const hasStorePeer = status.peers.some(p => p.connected && p.protocols.some(proto => proto.includes('/store/')));

    return (
        <div className="min-h-screen bg-cypher-void font-mono pb-16 text-cypher-text selection:bg-cypher-accent selection:text-black flex flex-col relative">
            <header className="sticky top-0 z-50 bg-cypher-void/90 backdrop-blur-sm border-b border-cypher-border shadow-sm">
                <div className="container mx-auto px-4 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-1.5 border border-cypher-text text-cypher-text"><Terminal size={20} /></div>
                        <div><h1 className="text-xl font-bold tracking-tight text-white uppercase">Get<span className="text-cypher-accent">Wakud</span></h1></div>
                    </div>
                    
                    <div className="hidden md:flex flex-1 max-w-md mx-8">
                        <div className="relative w-full group">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-cypher-muted w-4 h-4" />
                            <input 
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="SEARCH_HASH_TOPIC_OR_PAYLOAD"
                                className="w-full pl-10 pr-4 py-1.5 bg-cypher-card border border-cypher-border rounded-none text-cypher-text placeholder-cypher-muted/50 focus:outline-none focus:border-cypher-accent text-sm font-mono transition-all"
                            />
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        <CypherButton onClick={handleConnectWallet} disabled={isWalletConnecting} className={`text-xs ${walletAddress ? 'border-cypher-accent text-cypher-accent' : ''}`}>
                            {walletAddress ? <LogOut size={14} /> : <Wallet size={14} />}
                            {isWalletConnecting ? "CONNECTING..." : walletAddress ? `${walletAddress.substring(0,6)}...${walletAddress.substring(38)}` : "CONNECT WALLET"}
                        </CypherButton>

                        <div className="flex items-center gap-2 border border-cypher-border px-3 py-1 bg-cypher-card">
                            {status.isReady ? (
                                <>
                                    <div className={`w-2 h-2 rounded-full ${connectedPeersCount > 0 ? 'bg-cypher-accent shadow-[0_0_8px_#00ff41]' : 'bg-yellow-500'}`} />
                                    <span className={`text-[10px] font-bold uppercase tracking-widest hidden sm:inline ${connectedPeersCount > 0 ? 'text-cypher-accent' : 'text-yellow-500'}`}>{connectedPeersCount > 0 ? 'ONLINE' : 'SCANNING'}</span>
                                </>
                            ) : (
                                <>
                                    <div className="w-2 h-2 bg-red-500 animate-pulse" />
                                    <span className="text-[10px] font-bold text-red-500 uppercase tracking-widest hidden sm:inline">OFFLINE</span>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            <main className="container mx-auto px-4 py-8 space-y-8 flex-1 mb-12">
                {status.error && (<ErrorBanner message={status.error} onDismiss={() => setStatus(prev => ({...prev, error: null}))} />)}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <StatCard icon={Zap} label="MPS_RATE" value={`${networkStats.mps}`} subtext="MSGS / SEC" />
                    <StatCard icon={Gauge} label="BANDWIDTH" value={`${networkStats.kbs} KB/s`} subtext="INGRESS_RATE" />
                    <StatCard icon={Server} label="PEERS" value={status.peers.length} subtext={`${connectedPeersCount} ACTIVE`} />
                    <StatCard icon={RadioReceiver} label="UPLINK" value={uplinkMode.toUpperCase()} subtext={uplinkRoom || "NO_CHANNEL"} statusColor={uplinkRoom ? "text-cypher-accent" : "text-cypher-muted"} />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 space-y-6">
                        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-cypher-border pb-4">
                            <div className="flex space-x-2">
                                <CypherButton variant={activeTab === 'live' ? 'primary' : 'secondary'} onClick={() => setActiveTab('live')} className="text-xs"><Terminal size={14} /> LIVE_FEED</CypherButton>
                                <CypherButton variant={activeTab === 'history' ? 'primary' : 'secondary'} onClick={() => setActiveTab('history')} className="text-xs"><History size={14} /> ARCHIVES</CypherButton>
                            </div>

                            {activeTab === 'live' && <div className="text-[9px] text-cypher-accent font-bold animate-pulse border border-cypher-accent px-2 py-0.5 uppercase">● Auto_Heal_Active</div>}
                            {activeTab === 'history' && (
                                <div className="flex items-center gap-2 overflow-x-auto">
                                    {TIME_RANGES.map(range => (
                                        <button key={range.label} onClick={() => setSelectedRange(range)} className={`text-[10px] font-bold px-2 py-1 uppercase tracking-widest transition-all border ${selectedRange.label === range.label ? 'bg-cypher-void text-cypher-accent border-cypher-accent' : 'text-cypher-muted border-cypher-border hover:border-cypher-text hover:text-cypher-text'}`}>{range.label}</button>
                                    ))}
                                    <CypherButton onClick={() => fetchHistory(undefined, false)} isLoading={isLoadingHistory} className="text-xs py-1 h-7">EXEC_QUERY</CypherButton>
                                </div>
                            )}
                        </div>
                        
                        {/* Tab Content */}
                        <>
                            {activeTab === 'history' && historyMessages.length > 0 && (
                                <ActivityGraph messages={historyMessages} />
                            )}

                            <MessageList 
                                title={activeTab === 'live' ? `TRANSMISSION: ${uplinkRoom ? uplinkRoom.toUpperCase() : "PUBLIC_FREQ"}` : "ARCHIVED_DATA"} 
                                messages={activeTab === 'live' ? liveMessages : historyMessages} 
                                isLoading={activeTab === 'history' && isLoadingHistory && historyMessages.length === 0}
                                isEmpty={(activeTab === 'live' ? liveMessages : historyMessages).length === 0}
                                emptyMessage={searchTerm ? `NO_RESULTS_FOR_QUERY: "${searchTerm}"` : (activeTab === 'live' && !status.isReady ? "INITIALIZING_NETWORK_UPLINK..." : undefined)}
                                onVerify={activeTab === 'live' ? handleVerifyMessage : undefined}
                                onClear={handleClearData}
                                onLoadMore={activeTab === 'history' && historyMessages.length > 0 ? () => fetchHistory(undefined, true) : undefined}
                                onReply={handleReply}
                            />
                        </>
                    </div>

                    <div className="space-y-6">
                        {/* Uplink Control Panel */}
                        <CypherCard className="p-6">
                             <h3 className="text-sm font-bold font-mono text-cypher-text mb-4 border-b border-cypher-border pb-2 flex items-center gap-2 uppercase tracking-widest"><Lock size={14} /> Secure_Uplink</h3>
                             <div className="space-y-4">
                                <div>
                                    <label className="text-[10px] font-bold text-cypher-muted uppercase block mb-2 tracking-widest">Frequency_Name (Room)</label>
                                    <CypherInput value={uplinkRoomInput} onChange={(e) => setUplinkRoomInput(e.target.value)} placeholder="e.g. secret-base" disabled={uplinkMode !== 'idle'} />
                                </div>

                                {uplinkMode === 'idle' ? (
                                    <div className="grid grid-cols-2 gap-2">
                                        <CypherButton onClick={handleCreateUplink} disabled={!walletAddress || !uplinkRoomInput} variant="primary"><Zap size={14} /> CREATE</CypherButton>
                                        <CypherButton onClick={handleScanUplink} disabled={!walletAddress || !uplinkRoomInput} variant="secondary"><Radio size={14} /> SCAN</CypherButton>
                                    </div>
                                ) : (
                                    <div className="border border-cypher-accent p-2 bg-cypher-accent/10">
                                        <div className="flex justify-between items-center mb-2">
                                            <span className="text-[10px] text-cypher-accent font-bold uppercase">{uplinkMode === 'operator' ? 'UPLINK ESTABLISHED' : 'LINKED'}</span>
                                            <button onClick={() => { setUplinkMode('idle'); setUplinkRoom(""); setActiveTopic(DEFAULT_TOPIC); }} className="text-[10px] underline">Disconnect</button>
                                        </div>
                                        <div className="text-xs font-bold text-white uppercase tracking-widest">{uplinkRoom}</div>
                                    </div>
                                )}

                                {!walletAddress && <p className="text-[9px] text-cypher-alert mt-1 italic">* Wallet required for uplink operations</p>}

                                {/* Operator Requests Panel */}
                                {uplinkMode === 'operator' && pendingRequests.length > 0 && (
                                    <div className="mt-4 border-t border-cypher-border pt-2">
                                        <label className="text-[10px] font-bold text-cypher-alert uppercase block mb-2 tracking-widest flex items-center gap-1 animate-pulse"><RadioReceiver size={10} /> Incoming_Knocks</label>
                                        <div className="space-y-2">
                                            {pendingRequests.map(req => (
                                                <div key={req.id} className="bg-cypher-void border border-cypher-border p-2 flex justify-between items-center">
                                                    <div className="text-[9px] truncate max-w-[100px]">{req.requester}</div>
                                                    <CypherButton onClick={() => handleAuthorize(req)} className="h-6 px-2 text-[9px]"><Key size={10} /> AUTH</CypherButton>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                             </div>
                        </CypherCard>

                        {uplinkMode === 'operator' && (
                            <RoomManagement
                                addresses={accessControlConditions
                                    .map((acc: any) => acc.returnValueTest.value)
                                    .filter((value) => value !== '0')}
                                onAddAddress={handleAddAddress}
                                onRemoveAddress={handleRemoveAddress}
                            />
                        )}

                        <CypherCard className="p-6">
                            <h3 className="text-sm font-bold font-mono text-cypher-text mb-4 border-b border-cypher-border pb-2 flex items-center gap-2 uppercase tracking-widest"><RefreshCw size={14} /> System_Config</h3>
                            <div className="space-y-4">
                                <div>
                                    <label className="text-[10px] font-bold text-cypher-muted uppercase block mb-2 tracking-widest">Network_Presets</label>
                                    <div className="mb-2 relative">
                                        <select onChange={handlePresetChange} value={activeTopic} className="w-full bg-cypher-void border border-cypher-border text-xs p-2 text-cypher-text font-mono uppercase focus:outline-none focus:border-cypher-accent appearance-none">
                                            <option value="" disabled>-- SELECT NETWORK --</option>
                                            {KNOWN_APP_TOPICS.map(t => (
                                                <option key={t.label} value={t.value} disabled={!t.value}>
                                                    {t.label}
                                                </option>
                                            ))}
                                        </select>
                                        <Globe size={12} className="absolute right-3 top-2.5 text-cypher-muted pointer-events-none" />
                                    </div>

                                    <label className="text-[10px] font-bold text-cypher-muted uppercase block mb-2 tracking-widest mt-4">Active_Topic</label>
                                    <div className="flex gap-2 mb-2">
                                        <CypherInput value={topicInput} onChange={(e) => setTopicInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleTopicSubmit(undefined)} className="text-xs" placeholder="/app/v/topic/encoding" />
                                        <CypherButton onClick={() => handleTopicSubmit(undefined)} disabled={topicInput === activeTopic} className="px-3"><RefreshCw size={14} /></CypherButton>
                                    </div>
                                    
                                    <label className="text-[10px] font-bold text-cypher-muted uppercase block mb-2 tracking-widest border-t border-cypher-border pt-4">Connectivity_Tools</label>
                                    <div className="mb-3 space-y-2">
                                        <CypherButton onClick={handleBoostSignal} isLoading={isDialing} variant="primary" className="w-full justify-center border-cypher-accent text-cypher-accent hover:bg-cypher-accent hover:text-black font-bold"><Radio size={14} /> BOOST_SIGNAL (FLEET)</CypherButton>
                                        <CypherButton onClick={handleRestart} variant="secondary" className="w-full justify-center"><Power size={14} /> RESTART_NODE</CypherButton>
                                    </div>
                                    
                                    <label className="text-[8px] font-bold text-cypher-muted uppercase block mb-1">Direct Connect (Hydra Node)</label>
                                    <div className="mb-2 p-2 border border-cypher-border bg-cypher-card/50">
                                        <div className="flex items-end gap-2">
                                            <div className="flex-1">
                                                <label className="text-[8px] text-cypher-muted block mb-1">SERVER IP / NGROK</label>
                                                <CypherInput 
                                                    value={helperIp} 
                                                    onChange={(e) => setHelperIp(e.target.value)} 
                                                    placeholder="e.g. 1234.ngrok-free.app" 
                                                    className="text-xs h-7 bg-black" 
                                                />
                                            </div>
                                            <CypherButton onClick={handleGenerateMultiaddr} variant="secondary" className="h-7 px-2 text-[9px] whitespace-nowrap">Generate</CypherButton>
                                        </div>
                                        <div className="mt-1 flex justify-between items-center text-[8px] text-cypher-muted">
                                             <a href="https://dashboard.ngrok.com/tunnels/agents" target="_blank" className="hover:text-cypher-accent underline">Need Ngrok?</a>
                                             {helperIp.includes("ngrok") && (
                                                <a href={helperIp.startsWith("http") ? helperIp : `https://${helperIp}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-cypher-accent border border-cypher-accent/50 px-1 rounded hover:bg-cypher-accent hover:text-black transition-colors font-bold">
                                                    🔓 Open Tunnel first
                                                </a>
                                             )}
                                        </div>
                                    </div>

                                    <div className="flex gap-2">
                                        <CypherInput value={peerInput} onChange={(e) => setPeerInput(e.target.value)} placeholder="/ip4/..." className="text-xs" />
                                        <CypherButton onClick={handleDialPeer} isLoading={isDialing} className="px-3" variant="primary"><Link size={14} /></CypherButton>
                                    </div>
                                </div>
                            </div>
                        </CypherCard>

                        <CypherCard className="p-0">
                            <div className="p-3 border-b border-cypher-border bg-cypher-card">
                                <h3 className="text-sm font-bold font-mono text-cypher-text flex justify-between items-center uppercase tracking-widest"><span>Active_Nodes</span><span className="text-[10px] bg-cypher-accent text-black px-1.5 py-0.5">{connectedPeersCount} / {status.peers.length}</span></h3>
                            </div>
                            <div className="max-h-[200px] overflow-y-auto p-2 space-y-1 custom-scrollbar">
                                {sortedPeers.map((peer, i) => (
                                    <div key={peer.id} className={`flex flex-col p-2 border transition-all duration-300 group ${peer.id === hydraNodeId ? 'border-cypher-accent bg-cypher-accent/5' : peer.connected ? 'border-transparent hover:border-cypher-border hover:bg-cypher-border/10' : 'border-dashed border-cypher-border/30 opacity-60'}`}>
                                        <div className="flex items-center gap-3">
                                            <div className={`w-5 h-5 flex items-center justify-center font-bold text-[10px] border ${peer.id === hydraNodeId ? 'bg-cypher-accent text-black border-cypher-accent' : peer.connected ? 'bg-transparent text-cypher-text border-cypher-border' : 'bg-cypher-void text-cypher-muted border-cypher-border/50'}`}>
                                                {peer.id === hydraNodeId ? <Cpu size={12} /> : i + 1}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex justify-between items-center mb-0.5">
                                                    <div className={`text-[10px] font-mono font-bold truncate ${peer.connected ? 'text-cypher-text' : 'text-cypher-muted line-through decoration-cypher-alert/50'}`}>{peer.id.substring(0, 8)}...</div>
                                                    {renderProtocolBadges(peer.protocols)}
                                                </div>
                                            </div>
                                        </div>
                                        {peer.connected && peer.protocols.some(p => p.includes('/store/')) && (
                                            <div className="mt-2 pl-8 hidden group-hover:block animate-in fade-in">
                                                <button onClick={() => fetchHistory(peer.id, false)} className="text-[9px] w-full text-center bg-cypher-void border border-cypher-border text-cypher-accent hover:bg-cypher-accent hover:text-black py-1 uppercase font-bold flex items-center justify-center gap-1"><DownloadCloud size={10} /> Query_This_Peer</button>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </CypherCard>
                    </div>
                </div>
            </main>
            
            <div className="container mx-auto px-4 mt-auto">
                <SystemLog logs={systemLogs} onClear={() => setSystemLogs([])} />
            </div>

            {/* CLI INPUT (Only visible when connected & linked) */}
            {walletAddress && uplinkMode !== 'idle' && (
                <div className="fixed bottom-0 left-0 right-0 bg-cypher-void border-t border-cypher-accent p-2 shadow-[0_0_20px_rgba(0,255,65,0.1)]">
                    {replyingTo && (
                        <div className="container mx-auto px-4 text-xs text-cypher-muted mb-1">
                            Replying to: {replyingTo.id.substring(0, 10)}...
                            <button onClick={() => setReplyingTo(null)} className="ml-2 text-cypher-accent underline">Cancel</button>
                        </div>
                    )}
                    <div className="container mx-auto px-4 flex items-center gap-2">
                        <span className="text-cypher-accent font-bold text-xs whitespace-nowrap">{uplinkRoom}@getwakud:~$</span>
                        <input 
                            value={cliInput}
                            onChange={(e) => setCliInput(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && sendCliMessage()}
                            className="w-full bg-transparent border-none text-white font-mono text-sm focus:ring-0 focus:outline-none placeholder-cypher-muted"
                            placeholder="TRANSMIT_PACKET..."
                            autoFocus
                        />
                        <button onClick={sendCliMessage} disabled={!cliInput} className="text-cypher-accent hover:text-white transition-colors">
                            <Send size={16} />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default App;
