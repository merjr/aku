
import React, { useMemo } from 'react';
import { WakuMessage } from '../types';
import { CypherCard } from './UI';
import { BarChart2 } from 'lucide-react';

interface ActivityGraphProps {
    messages: WakuMessage[];
}

export const ActivityGraph: React.FC<ActivityGraphProps> = ({ messages }) => {
    // Calculate buckets
    const chartData = useMemo(() => {
        if (messages.length === 0) return [];

        // Sort by time
        const sorted = [...messages].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
        const start = sorted[0].timestamp.getTime();
        const end = sorted[sorted.length - 1].timestamp.getTime();
        const range = end - start;

        // Determine bucket size (aim for ~40 bars)
        const bucketCount = 40;
        const bucketSize = Math.max(range / bucketCount, 1000); // Min 1 second

        const buckets = new Array(bucketCount).fill(0);
        
        sorted.forEach(msg => {
            const offset = msg.timestamp.getTime() - start;
            const index = Math.min(Math.floor(offset / bucketSize), bucketCount - 1);
            buckets[index]++;
        });

        const maxCount = Math.max(...buckets, 1);

        return buckets.map((count, i) => ({
            count,
            height: (count / maxCount) * 100,
            timeLabel: new Date(start + i * bucketSize).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }));
    }, [messages]);

    if (messages.length === 0) return null;

    return (
        <CypherCard className="p-4">
            <h3 className="text-sm font-bold font-mono text-cypher-text mb-4 border-b border-cypher-border pb-2 flex items-center gap-2 uppercase tracking-widest">
                <BarChart2 size={14} /> Network_Activity_Histogram
            </h3>
            
            <div className="h-32 flex items-end justify-between gap-1 mt-2">
                {chartData.map((bar, i) => (
                    <div key={i} className="flex-1 flex flex-col items-center group relative h-full justify-end">
                        <div 
                            className="w-full bg-cypher-accent/20 border-t border-l border-r border-cypher-accent hover:bg-cypher-accent/50 transition-all min-h-[1px]"
                            style={{ height: `${Math.max(bar.height, 1)}%` }}
                        ></div>
                        
                        {/* Tooltip */}
                        <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 bg-cypher-card border border-cypher-border p-2 z-10 hidden group-hover:block whitespace-nowrap">
                            <div className="text-[10px] text-cypher-accent font-bold">{bar.count} Msgs</div>
                            <div className="text-[9px] text-cypher-muted">{bar.timeLabel}</div>
                        </div>
                    </div>
                ))}
            </div>
            
            <div className="flex justify-between mt-2 text-[9px] text-cypher-muted font-mono uppercase">
                <span>{chartData[0]?.timeLabel}</span>
                <span>Time_Axis -&gt;</span>
                <span>{chartData[chartData.length - 1]?.timeLabel}</span>
            </div>
        </CypherCard>
    );
};
