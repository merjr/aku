
import React, { useState } from 'react';
import { Loader2, AlertTriangle, X, Lock, FileText, FileJson, Image as ImageIcon, Eye, Radio, Globe, Zap, CheckCircle } from 'lucide-react';
import { WakuService } from '../services/wakuService';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger';
  isLoading?: boolean;
}

export const CypherButton: React.FC<ButtonProps> = ({ 
  children, 
  variant = 'primary', 
  className = '', 
  isLoading,
  ...props 
}) => {
  const baseStyle = "font-mono uppercase tracking-widest text-xs border transition-all duration-100 flex items-center justify-center gap-2 disabled:opacity-30 disabled:cursor-not-allowed active:translate-y-px";
  
  const variants = {
    // Primary: White Border, White Text. Hover: Green Border, Green Text.
    primary: "bg-cypher-void border-cypher-text text-cypher-text hover:border-cypher-accent hover:text-cypher-accent",
    // Secondary: Grey Border, Grey Text. Hover: White Border, White Text.
    secondary: "bg-transparent border-cypher-border text-cypher-muted hover:border-cypher-text hover:text-cypher-text",
    // Danger: Red Border/Text
    danger: "bg-transparent border-cypher-alert text-cypher-alert hover:bg-cypher-alert hover:text-black"
  };

  return (
    <button 
      className={`${baseStyle} ${variants[variant]} px-4 py-2 ${className}`}
      {...props}
    >
      {isLoading && <Loader2 className="animate-spin w-3 h-3" />}
      {children}
    </button>
  );
};

export const CypherCard: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`relative bg-cypher-card border border-cypher-border ${className}`}>
    {children}
  </div>
);

export const CypherInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = (props) => (
  <input 
    {...props}
    className={`bg-cypher-void border border-cypher-border text-cypher-text font-mono p-2 text-sm focus:outline-none focus:border-cypher-accent focus:ring-1 focus:ring-cypher-accent placeholder-cypher-muted/50 w-full transition-colors ${props.className}`}
  />
);

export const ErrorBanner: React.FC<{ message: string; onDismiss: () => void }> = ({ message, onDismiss }) => (
    <div className="bg-cypher-alert/10 border border-cypher-alert text-cypher-alert p-3 flex items-center justify-between animate-in fade-in slide-in-from-top-2">
        <div className="flex items-center gap-3">
            <AlertTriangle size={18} />
            <span className="font-mono text-sm font-bold uppercase">System Error: {message}</span>
        </div>
        <button onClick={onDismiss} className="hover:text-white transition-colors">
            <X size={18} />
        </button>
    </div>
);

export const HexDataView: React.FC<{ data: Uint8Array; topic?: string; decodeFn: (b: Uint8Array) => string | null }> = ({ data, topic, decodeFn }) => {
    const waku = WakuService.getInstance();
    const hex = [...data].map((b: number) => b.toString(16).padStart(2, '0')).join('');
    const text = decodeFn(data);
    const { entropy, isEncrypted } = waku.getPayloadStats(data);
    const contentType = waku.detectContentType(data);
    const protocolInfo = topic ? waku.getProtocolInfo(topic, data) : null;
    const [showImage, setShowImage] = useState(false);

    // Prepare image source if needed
    let imgSrc = '';
    if (contentType === 'image') {
        const blob = new Blob([data]);
        imgSrc = URL.createObjectURL(blob);
    }

    // Format JSON
    let formattedJson = '';
    if (contentType === 'json' && text) {
        try {
            const obj = JSON.parse(text);
            formattedJson = JSON.stringify(obj, null, 2);
        } catch (e) { formattedJson = text; }
    }

    return (
        <div className="font-mono text-xs bg-cypher-void border border-cypher-border p-3 text-cypher-text shadow-inner">
            
            {/* Protocol Card */}
            {protocolInfo && (
                <div className="mb-4 border border-cypher-accent/50 bg-cypher-accent/10 p-3">
                    <div className="flex items-center gap-2 mb-1">
                        <Zap size={14} className="text-cypher-accent" />
                        <span className="text-cypher-accent font-bold uppercase tracking-widest text-[10px]">Detected Protocol: {protocolInfo.name}</span>
                    </div>
                    <div className="text-cypher-text font-bold text-xs">{protocolInfo.details}</div>
                    
                    {/* VERIFIED CONTENT for Signed Messages */}
                    {protocolInfo.extractedContent && (
                        <div className="mt-2 pt-2 border-t border-cypher-accent/30">
                            <div className="flex items-center gap-1 text-[10px] text-cypher-accent mb-1 font-bold uppercase">
                                <CheckCircle size={10} /> Verified Content
                            </div>
                            <div className="bg-cypher-void border border-cypher-accent p-2 text-white font-mono break-all">
                                {protocolInfo.extractedContent}
                            </div>
                        </div>
                    )}
                </div>
            )}

            <div className="flex justify-between items-center mb-3 border-b border-cypher-border pb-2">
                 <div className="flex items-center gap-2">
                     <span className="text-cypher-muted uppercase tracking-widest text-[10px]">Entropy_Analysis:</span>
                     <div className={`flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-bold border ${isEncrypted ? 'border-yellow-600 text-yellow-500' : 'border-cypher-accent text-cypher-accent'}`}>
                         {isEncrypted ? <Lock size={10} /> : <FileText size={10} />}
                         {isEncrypted ? 'ENCRYPTED / COMPRESSED' : contentType.toUpperCase()}
                     </div>
                 </div>
                 <div className="flex items-center gap-2 text-[10px] text-cypher-muted">
                     <span>{entropy.toFixed(2)} bits/byte</span>
                     <div className="w-16 h-1 bg-cypher-border rounded-full overflow-hidden">
                         <div className={`h-full ${isEncrypted ? 'bg-yellow-600' : 'bg-cypher-accent'}`} style={{ width: `${(entropy/8)*100}%` }}></div>
                     </div>
                 </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                    <span className="text-cypher-muted block mb-1 uppercase tracking-widest text-[10px]">&gt; Raw_Hex_Stream</span>
                    <div className="break-all text-cypher-text/70 leading-relaxed font-mono max-h-32 overflow-y-auto custom-scrollbar">{hex}</div>
                </div>
                <div>
                    <div className="flex justify-between mb-1">
                        <span className="text-cypher-muted uppercase tracking-widest text-[10px]">&gt; Content_Preview</span>
                        {contentType === 'image' && (
                            <button onClick={() => setShowImage(!showImage)} className="text-[9px] flex items-center gap-1 text-cypher-accent hover:underline">
                                <Eye size={10} /> {showImage ? 'Hide' : 'View'} Image
                            </button>
                        )}
                    </div>
                    
                    {contentType === 'image' && showImage ? (
                        <div className="border border-cypher-accent bg-black p-2 flex justify-center">
                            <img src={imgSrc} alt="Payload content" className="max-h-48 max-w-full object-contain" />
                        </div>
                    ) : contentType === 'image' && !showImage ? (
                        <div className="text-cypher-muted italic p-2 border border-cypher-border border-dashed opacity-50 flex items-center gap-2">
                            <ImageIcon size={12} /> Binary Image Data Detected ({data.length} bytes)
                        </div>
                    ) : contentType === 'json' ? (
                        <div className="break-all text-green-300 leading-relaxed font-mono bg-cypher-card/50 p-2 border border-cypher-border max-h-32 overflow-y-auto custom-scrollbar whitespace-pre-wrap">
                            {formattedJson}
                        </div>
                    ) : text ? (
                        <div className="break-all text-white leading-relaxed font-mono bg-cypher-card/50 p-2 border border-cypher-border max-h-32 overflow-y-auto custom-scrollbar">{text}</div>
                    ) : (
                        <div className="text-cypher-muted italic p-2 border border-cypher-border border-dashed opacity-50 flex items-center gap-2">
                            <Lock size={12} /> Unintelligible Data (High Entropy)
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
