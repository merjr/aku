import React from 'react';
import { LucideIcon } from 'lucide-react';
import { CypherCard } from './UI';

interface StatCardProps {
    icon: LucideIcon;
    label: string;
    value: string | number;
    subtext?: string;
    statusColor?: string;
}

export const StatCard: React.FC<StatCardProps> = ({ icon: Icon, label, value, subtext, statusColor = "text-cypher-accent" }) => (
    <CypherCard className="p-4 group hover:border-cypher-accent transition-colors duration-200">
        <div className="flex items-center space-x-4">
            <div className="p-2 border border-cypher-border text-cypher-muted group-hover:border-cypher-accent group-hover:text-cypher-accent transition-colors">
                <Icon size={20} />
            </div>
            <div>
                <p className="text-cypher-muted font-mono text-[10px] uppercase tracking-widest">{label}</p>
                <h3 className={`text-xl font-bold font-mono ${statusColor === 'text-cypher-accent' ? 'text-cypher-text' : statusColor}`}>
                    {value}
                </h3>
                {subtext && <p className="text-[10px] text-cypher-muted/70 font-mono">{subtext}</p>}
            </div>
        </div>
    </CypherCard>
);