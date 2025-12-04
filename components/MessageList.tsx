import React, { useState, useEffect } from 'react';
import { Laptop, Cloud, ChevronDown, ChevronRight, Hash, Clock, Binary, Fingerprint, Activity, Copy, Check, ChevronLeft, Trash2, Download, ArchiveRestore } from 'lucide-react';
import { WakuMessage } from '../types';
import { HexDataView, CypherButton } from './UI';
import { WakuService } from '../services/wakuService';

interface MessageListProps {
    messages: WakuMessage[];
    title: string;
    isLoading?: boolean;
    isEmpty?: boolean;
    emptyMessage?: string;
    onVerify?: (msg: WakuMessage) => void;
    onClear?: () => void;
    onLoadMore?: () => void;
    onReply?: (msg: WakuMessage) => void;
}

const CopyButton: React.FC<{ text: string }> = ({ text }) => {
    const [copied, setCopied] = useState(false);
    const handleCopy = (e: React.MouseEvent) => {
        e.stopPropagation();
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <button onClick={handleCopy} className="text-cypher-muted hover:text-cypher-accent transition-colors ml-2">
            {copied ? <Check size={12} /> : <Copy size={12} />}
        </button>
    );
};

const MessageRow: React.FC<{
    msg: WakuMessage;
    allMessages: WakuMessage[];
    level: number;
    expandedId: string | null;
    toggleExpand: (id: string) => void;
    onVerify?: (msg: WakuMessage) => void;
    onReply?: (msg: WakuMessage) => void;
}> = ({ msg, allMessages, level, expandedId, toggleExpand, onVerify, onReply }) => {
    const wakuService = WakuService.getInstance();
    const replies = allMessages.filter(m => m.parentId === msg.id);

    const formatTime = (date: Date) => {
        try {
            return date.toLocaleTimeString(undefined, {
                hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3
            } as any);
        } catch { return "Invalid Date"; }
    };

    const formatFullDateTime = (date: Date) => {
        try {
            return date.toLocaleString(undefined, {
                year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3
            } as any);
        } catch { return "Invalid Date"; }
    };

    return (
        <>
            <tr
                onClick={() => toggleExpand(msg.id)}
                className={`cursor-pointer transition-colors hover:bg-cypher-border/20 ${expandedId === msg.id ? 'bg-cypher-border/30' : ''}`}
                style={{ paddingLeft: `${level * 20}px` }}
            >
                <td className="p-3 text-center text-cypher-muted">
                    {expandedId === msg.id ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </td>
                <td className="p-3 font-mono text-xs text-cypher-text group">
                    <div className="flex items-center gap-1">
                        {msg.hash.substring(0, 10)}...
                        <div onClick={(e) => e.stopPropagation()}>
                            <CopyButton text={msg.hash} />
                        </div>
                    </div>
                </td>
                <td className="p-3 font-mono text-xs text-cypher-muted">{formatTime(msg.timestamp)}</td>
                <td className="p-3"><span className="px-1.5 py-0.5 text-[10px] border border-cypher-border bg-cypher-card truncate max-w-[200px] block font-mono text-cypher-muted">{msg.contentTopic}</span></td>
                <td className="p-3 text-center">{msg.source === 'local' ? <span title="Live" className="text-cypher-accent"><Laptop size={14} className="mx-auto" /></span> : <span title="Archive" className="text-blue-400"><Cloud size={14} className="mx-auto" /></span>}</td>
                <td className="p-3 text-right font-mono text-xs text-cypher-muted">{msg.payload.length}B</td>
                {onVerify && (
                    <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                        {(msg.hash.includes("pending") || msg.hash.includes("verifying")) && (
                            <button onClick={() => onVerify(msg)} className={`hover:text-cypher-accent ${msg.hash.includes("verifying") ? 'animate-spin text-cypher-accent' : 'text-cypher-muted'}`}><Activity size={14} /></button>
                        )}
                    </td>
                )}
            </tr>
            {expandedId === msg.id && (
                <tr className="bg-cypher-card border-b border-cypher-border">
                    <td colSpan={onVerify ? 7 : 6} className="p-4">
                        <div className="animate-in fade-in slide-in-from-top-1 duration-200 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="border border-cypher-border p-3 bg-cypher-void">
                                    <h4 className="text-[10px] font-bold text-cypher-muted mb-3 uppercase flex items-center gap-2 border-b border-cypher-border pb-1"><Clock size={12} /> Time_Metrics</h4>
                                    <div className="space-y-1 text-xs font-mono text-cypher-muted">
                                        <div className="flex justify-between"><span className="opacity-50">LOCAL</span><span className="text-cypher-text">{formatFullDateTime(msg.timestamp)}</span></div>
                                        <div className="flex justify-between"><span className="opacity-50">UTC</span><span className="text-cypher-text">{msg.timestamp.toUTCString()}</span></div>
                                        <div className="flex justify-between"><span className="opacity-50">EPOCH</span><span className="text-cypher-text">{msg.timestamp.getTime()}</span></div>
                                    </div>
                                </div>
                                <div className="border border-cypher-border p-3 bg-cypher-void">
                                    <h4 className="text-[10px] font-bold text-cypher-muted mb-3 uppercase flex items-center gap-2 border-b border-cypher-border pb-1"><Fingerprint size={12} /> Object_ID</h4>
                                    <div className="space-y-1 text-xs font-mono text-cypher-muted">
                                        <div className="flex justify-between"><span className="opacity-50">UID</span><span className="truncate max-w-[200px] text-cypher-text">{msg.id}</span></div>
                                        <div className="flex justify-between items-center"><span className="opacity-50">HASH</span><div className="flex items-center gap-2"><span className="truncate max-w-[150px] text-cypher-text">{msg.hash}</span><CopyButton text={msg.hash} /></div></div>
                                        <div className="flex justify-between"><span className="opacity-50">SIZE</span><span className="text-cypher-text">{msg.payload.length} bytes</span></div>
                                    </div>
                                </div>
                            </div>
                            <div>
                                <h4 className="text-[10px] font-bold text-cypher-muted mb-2 uppercase flex items-center gap-2"><Binary size={12} /> Payload</h4>
                                <HexDataView data={msg.payload} topic={msg.contentTopic} decodeFn={(b) => wakuService.tryDecodeText(b)} />
                            </div>
                            {onReply && (
                                <div className="mt-4">
                                    <CypherButton onClick={() => onReply(msg)} variant="secondary" className="px-2 py-1 h-6 text-[9px]">
                                        REPLY
                                    </CypherButton>
                                </div>
                            )}
                        </div>
                    </td>
                </tr>
            )}
            {replies.map(reply => (
                <MessageRow
                    key={reply.id}
                    msg={reply}
                    allMessages={allMessages}
                    level={level + 1}
                    expandedId={expandedId}
                    toggleExpand={toggleExpand}
                    onVerify={onVerify}
                    onReply={onReply}
                />
            ))}
        </>
    );
};

export const MessageList: React.FC<MessageListProps> = ({ messages, title, isLoading, isEmpty, emptyMessage, onVerify, onClear, onLoadMore, onReply }) => {
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    
    const ITEMS_PER_PAGE = 10;

    useEffect(() => {
        setCurrentPage(1);
    }, [messages.length, title]);

    const totalPages = Math.ceil(messages.length / ITEMS_PER_PAGE);
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    const paginatedMessages = messages.slice(startIndex, startIndex + ITEMS_PER_PAGE);

    const toggleExpand = (id: string) => {
        setExpandedId(expandedId === id ? null : id);
    };

    const handleExportCSV = () => {
        if (messages.length === 0) return;
        const headers = ["ID", "Timestamp (ISO)", "Topic", "Payload (Hex)", "Hash", "Source", "Parent ID"];
        const rows = messages.map(m => [
            m.id, m.timestamp.toISOString(), m.contentTopic,
            WakuService.getInstance().bufferToHex(m.payload), m.hash, m.source, m.parentId || ''
        ]);
        const csvContent = "data:text/csv;charset=utf-8," + headers.join(",") + "\n" + rows.map(e => e.join(",")).join("\n");
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `waku_export_${Date.now()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="w-full font-mono flex flex-col h-full">
            <div className="bg-cypher-card border border-cypher-border border-b-0 px-4 py-2 flex flex-wrap justify-between items-center gap-2">
                <div className="flex items-center gap-4">
                    <h3 className="font-bold text-sm text-cypher-text uppercase tracking-widest flex items-center gap-2">
                        <Activity size={16} className="text-cypher-accent" /> {title}
                    </h3>
                    <span className="text-[10px] bg-cypher-void text-cypher-muted px-2 py-0.5 border border-cypher-border">
                        TOTAL: <span className="text-cypher-text">{messages.length}</span>
                    </span>
                </div>
                
                <div className="flex gap-2">
                    {onClear && messages.length > 0 && (
                        <CypherButton onClick={onClear} variant="secondary" className="px-2 py-1 h-6 text-[9px]">
                            <Trash2 size={10} /> CLEAR
                        </CypherButton>
                    )}
                    {messages.length > 0 && (
                        <CypherButton onClick={handleExportCSV} variant="secondary" className="px-2 py-1 h-6 text-[9px]">
                            <Download size={10} /> CSV
                        </CypherButton>
                    )}
                </div>
            </div>
            
            <div className="bg-cypher-void border border-cypher-border min-h-[400px] text-sm flex flex-col justify-between">
                <div>
                    {isLoading && messages.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-64 gap-4 text-cypher-muted">
                            <div className="w-8 h-8 border-2 border-cypher-accent border-t-transparent animate-spin"></div>
                            <p className="font-mono text-xs uppercase animate-pulse">Scanning_Archives...</p>
                        </div>
                    ) : isEmpty ? (
                        <div className="flex flex-col items-center justify-center h-64 gap-4 text-cypher-muted">
                            <Hash size={32} />
                            <p className="font-mono text-xs uppercase">{emptyMessage || "No_Data_Found"}</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-cypher-card text-[10px] uppercase text-cypher-muted border-b border-cypher-border">
                                        <th className="p-3 w-8"></th>
                                        <th className="p-3 font-normal tracking-widest">Hash_ID</th>
                                        <th className="p-3 font-normal tracking-widest">Timestamp</th>
                                        <th className="p-3 font-normal tracking-widest">Topic</th>
                                        <th className="p-3 font-normal text-center tracking-widest">Src</th>
                                        <th className="p-3 font-normal text-right tracking-widest">Size</th>
                                        {onVerify && <th className="p-3 w-10"></th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-cypher-border/40 text-cypher-text">
                                    {paginatedMessages.filter(m => !m.parentId).map((msg) => (
                                        <MessageRow
                                            key={msg.id}
                                            msg={msg}
                                            allMessages={messages}
                                            level={0}
                                            expandedId={expandedId}
                                            toggleExpand={toggleExpand}
                                            onVerify={onVerify}
                                            onReply={onReply}
                                        />
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                <div className="flex flex-col border-t border-cypher-border">
                    {/* Load More Button - Only in History Mode */}
                    {onLoadMore && messages.length > 0 && (
                        <button 
                            onClick={onLoadMore}
                            disabled={isLoading}
                            className="w-full bg-cypher-card text-cypher-accent py-2 text-xs font-bold uppercase tracking-widest hover:bg-cypher-accent hover:text-black transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                            {isLoading ? <div className="animate-spin w-3 h-3 border-2 border-current border-t-transparent"></div> : <ArchiveRestore size={14} />}
                            Load_Older_Records_From_Network
                        </button>
                    )}

                    {/* Pagination Controls */}
                    {!isLoading && !isEmpty && totalPages > 1 && (
                        <div className="flex justify-between items-center p-3 bg-cypher-card border-t border-cypher-border">
                            <button 
                                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                disabled={currentPage === 1}
                                className="text-cypher-muted hover:text-cypher-accent disabled:opacity-30 disabled:hover:text-cypher-muted transition-colors flex items-center gap-1 text-[10px] uppercase font-bold"
                            >
                                <ChevronLeft size={12} /> Prev
                            </button>
                            <div className="text-[10px] text-cypher-muted">
                                PAGE <span className="text-cypher-text font-bold">{currentPage}</span> / {totalPages}
                            </div>
                            <button 
                                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                                disabled={currentPage === totalPages}
                                className="text-cypher-muted hover:text-cypher-accent disabled:opacity-30 disabled:hover:text-cypher-muted transition-colors flex items-center gap-1 text-[10px] uppercase font-bold"
                            >
                                Next <ChevronRight size={12} />
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
