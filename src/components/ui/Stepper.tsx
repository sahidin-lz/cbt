import React from 'react';
import { Check } from 'lucide-react';

export interface StepItem {
  id: string;
  label: string;
}

interface StepperProps {
  steps: StepItem[];
  currentStepIndex: number;
  className?: string;
}

export const Stepper: React.FC<StepperProps> = ({
  steps,
  currentStepIndex,
  className = '',
}) => {
  return (
    <ol
      aria-label="Tahap proses"
      className={`flex flex-wrap items-center gap-2 sm:gap-3 ${className}`}
    >
      {steps.map((step, idx) => {
        const isDone = idx < currentStepIndex;
        const isActive = idx === currentStepIndex;
        return (
          <li key={step.id} className="flex items-center gap-2">
            <span
              className={`w-7 h-7 rounded-lg text-xs font-mono tabular-nums font-semibold inline-flex items-center justify-center border ${
                isDone
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : isActive
                    ? 'bg-blue-700 border-blue-700 text-white'
                    : 'bg-white border-slate-300 text-slate-500'
              }`}
            >
              {isDone ? <Check className="w-3.5 h-3.5" /> : idx + 1}
            </span>
            <span
              className={`text-sm ${
                isActive
                  ? 'font-semibold text-slate-900'
                  : isDone
                    ? 'font-medium text-emerald-700'
                    : 'font-normal text-slate-500'
              }`}
            >
              {step.label}
            </span>
            {idx < steps.length - 1 && (
              <span aria-hidden="true" className="text-slate-300 mx-1">
                /
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
};
