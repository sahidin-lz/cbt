import React from 'react';
import { Clock } from 'lucide-react';

interface ExamTimerProps {
  remainingSeconds: number;
  formattedTime: string;
  className?: string;
}

export const ExamTimer: React.FC<ExamTimerProps> = ({
  remainingSeconds,
  formattedTime,
  className = '',
}) => {
  const isCritical = remainingSeconds < 300; // < 5 menit -> red-600 putih
  const isWarning = !isCritical && remainingSeconds < 600; // < 10 menit -> amber-500 gelap

  const toneClasses = isCritical
    ? 'bg-red-600 border-red-600 text-white'
    : isWarning
      ? 'bg-amber-500 border-amber-500 text-slate-950'
      : 'bg-white/10 border-white/25 text-white';

  return (
    <div
      aria-live="polite"
      aria-label={`Sisa waktu ujian ${formattedTime}`}
      className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border font-mono tabular-nums text-xl font-semibold whitespace-nowrap shrink-0 ${toneClasses} ${className}`}
    >
      <Clock className="w-4 h-4 shrink-0" />
      <span>{formattedTime}</span>
    </div>
  );
};
