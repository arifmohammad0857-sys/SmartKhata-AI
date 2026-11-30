import React from 'react';

interface LogoProps {
  variant?: 'dark' | 'light';
  compact?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ variant = 'dark', compact = false }) => {
  const titleColor = variant === 'light' ? 'text-white' : 'text-[#101B2B]';

  return (
    <div className="flex items-center gap-2.5 select-none shrink-0">
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="9" fill={variant === 'light' ? '#18283F' : '#101B2B'} />
        <rect
          x="7"
          y="9"
          width="22"
          height="18"
          rx="3.5"
          stroke="#CBD5E1"
          strokeWidth="1.6"
        />
        <path d="M12 9V27" stroke="#10B981" strokeWidth="1.8" strokeLinecap="round" />
        <path
          d="M15.5 21.5L19.5 17.5L22.5 20L26.5 14.5"
          stroke="#10B981"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="26.5" cy="14.5" r="1.7" fill="#10B981" />
      </svg>
      {!compact && (
        <span className={`font-display text-[17px] font-bold tracking-tight whitespace-nowrap ${titleColor}`}>
          SmartKhata <span className="text-[#10B981]">AI</span>
        </span>
      )}
    </div>
  );
};
