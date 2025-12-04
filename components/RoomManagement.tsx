import React from 'react';
import { CypherButton, CypherCard, CypherInput } from './UI';
import { Lock, UserPlus, Trash2 } from 'lucide-react';

interface RoomManagementProps {
    addresses: string[];
    onAddAddress: (address: string) => void;
    onRemoveAddress: (address: string) => void;
}

export const RoomManagement: React.FC<RoomManagementProps> = ({ addresses, onAddAddress, onRemoveAddress }) => {
    const [newAddress, setNewAddress] = React.useState('');

    const handleAdd = () => {
        onAddAddress(newAddress);
        setNewAddress('');
    };

    return (
        <CypherCard className="p-6">
            <h3 className="text-sm font-bold font-mono text-cypher-text mb-4 border-b border-cypher-border pb-2 flex items-center gap-2 uppercase tracking-widest">
                <Lock size={14} /> Room Access Control
            </h3>
            <div className="space-y-4">
                <div>
                    <label className="text-[10px] font-bold text-cypher-muted uppercase block mb-2 tracking-widest">
                        Add User
                    </label>
                    <div className="flex gap-2">
                        <CypherInput
                            value={newAddress}
                            onChange={(e) => setNewAddress(e.target.value)}
                            placeholder="0x..."
                        />
                        <CypherButton onClick={handleAdd} variant="secondary">
                            <UserPlus size={14} />
                        </CypherButton>
                    </div>
                </div>
                <div>
                    <label className="text-[10px] font-bold text-cypher-muted uppercase block mb-2 tracking-widest">
                        Allowed Addresses
                    </label>
                    <div className="space-y-2">
                        {addresses.map((address) => (
                            <div key={address} className="flex items-center justify-between bg-cypher-void border border-cypher-border p-2">
                                <span className="text-xs truncate">{address}</span>
                                <CypherButton onClick={() => onRemoveAddress(address)} variant="danger" className="p-1 h-6">
                                    <Trash2 size={12} />
                                </CypherButton>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </CypherCard>
    );
};
