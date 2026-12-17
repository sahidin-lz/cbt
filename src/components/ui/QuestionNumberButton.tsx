import React from 'react';
import { Flag } from 'lucide-react';

interface QuestionNumberButtonProps {
  number: number;
  isCurrent: boolean;
  isAnswered: boolean;
  isFlagged: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export const QuestionNumberButton: React.FC<QuestionNumberButtonProps> = ({
  number,
  isCurrent,
  isAnswered,
  isFlagged,
  disabled,
  onClick,
}) => {
  const stateClass = isFlagged
    ? 'bg-amber-500 border-amber-500 text-slate-950 hover:bg-amber-400'
    : isAnswered
      ? 'bg-emerald-700 border-emerald-700 text-white hover:bg-emerald-800'
      : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50';

  const activeRingClass = isCurrent
    ? 'ring-2 ring-[#0F2A52] ring-offset-2'
    : '';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={`Soal nomor ${number}${
        isFlagged ? ', ditandai ragu-ragu' : isAnswered ? ', sudah dijawab' : ', belum dijawab'
      }${isCurrent ? ', sedang dibuka' : ''}`}
      aria-current={isCurrent ? 'step' : undefined}
      className={`relative w-full min-h-[40px] lg:min-h-[36px] rounded-lg border font-mono tabular-nums text-sm font-semibold flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${stateClass} ${activeRingClass}`}
    >
      <span>{number}</span>
      {isFlagged && (
        <Flag
          aria-hidden="true"
          className="w-2.5 h-2.5 absolute top-1 right-1 text-slate-950 fill-slate-950"
        />
      )}
    </button>
  );
};
