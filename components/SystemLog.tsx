
import React, { useEffect, useRef } from 'react';
import { Terminal, XCircle, CheckCircle, Info, AlertTriangle } from 'lucide-react';
import { LogEntry } from '../types';

interface SystemLogProps {
    logs: LogEntry[];
    onClear: () => void;
}

export const SystemLog: React.FC<SystemLogProps> = ({ logs, onClear }) => {
    const listRef = useRef<HTMLDivElement>(null);

    // Auto-scroll logic: modifying scrollTop of the container prevents the whole page
    // from jumping (which happens with scrollIntoView)
    useEffect(() => {
        if (listRef.current) {
            listRef.current.scrollTop = listRef.current.scrollHeight;
        }
    }, [logs]);

    const getIcon = (level: string) => {
        switch(level) {
            case 'error': return <XCircle size={10} className="text-cypher-alert" />;
            case 'success': return <CheckCircle size={10} className="text-cypher-accent" />;
            case 'warn': return <AlertTriangle size={10} className="text-yellow-500" />;
            default: return <Info size={10} className="text-cypher-muted" />;
        }
    };

    return (
        <div className="bg-cypher-void border border-cypher-border h-48 flex flex-col font-mono text-xs">
            <div className="flex justify-between items-center bg-cypher-card px-3 py-1 border-b border-cypher-border">
                <span className="text-cypher-text font-bold uppercase tracking-widest flex items-center gap-2">
                    <Terminal size={12} /> System_Log_Console
                </span>
                <button onClick={onClear} className="text-[10px] text-cypher-muted hover:text-white uppercase">Clear</button>
            </div>
            <div ref={listRef} className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar scroll-smooth">
                {logs.length === 0 && <span className="text-cypher-muted italic opacity-50">&gt; System ready...</span>}
                {logs.map(log => (
                    <div key={log.id} className="flex gap-2 items-start hover:bg-cypher-card/50 p-0.5 rounded">
                        <span className="text-cypher-muted text-[10px] whitespace-nowrap opacity-60">
                            [{log.timestamp.toLocaleTimeString([], {hour12: false, hour:'2-digit', minute:'2-digit', second:'2-digit'})}]
                        </span>
                        <div className="mt-0.5">{getIcon(log.level)}</div>
                        <span className={`break-all ${
                            log.level === 'error' ? 'text-cypher-alert' : 
                            log.level === 'success' ? 'text-cypher-accent' : 
                            'text-cypher-text'
                        }`}>
                            {log.message}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
};
