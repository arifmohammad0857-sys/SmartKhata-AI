import React from 'react';
import { AiChatPanel } from '../components/AiChatPanel';

export const AiAssistantView: React.FC = () => {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#101B2B]">
          SmartKhata AI Business Assistant
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Powered by Gemini AI — grounded strictly in your authenticated business ledger, budget, Khata, inventory, and forecasts
        </p>
      </div>

      <AiChatPanel />
    </div>
  );
};
