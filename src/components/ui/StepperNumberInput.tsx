import React from 'react';
import { Minus, Plus } from 'lucide-react';

interface StepperNumberInputProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
  onBlurSave?: () => void;
  step?: number;
  min?: number;
  allowDecimal?: boolean;
  helperText?: string;
  highlight?: boolean;
}

export const StepperNumberInput: React.FC<StepperNumberInputProps> = ({
  label,
  value,
  onChange,
  onBlurSave,
  step = 1,
  min = 0,
  allowDecimal = false,
  helperText,
  highlight = false,
}) => {
  const numVal = Number(value === '' ? 0 : value);

  const adjust = (delta: number) => {
    const base = Number.isFinite(numVal) ? numVal : 0;
    const raw = Math.max(min, base + delta);
    const next = allowDecimal ? String(Number(raw.toFixed(2))) : String(Math.round(raw));
    onChange(next);
    if (onBlurSave) {
      setTimeout(onBlurSave, 0);
    }
  };

  return (
    <div>
      <label className="block text-sm font-bold text-[#3B2314] dark:text-[#FFF4E2]">
        {label}
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => adjust(-step)}
          className="flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-full border-2 border-[#DCC3A1] bg-[#FFF8EC] text-[#3B2314] active:scale-95 dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2]"
          aria-label={`Restar ${step} a ${label}`}
        >
          <Minus className="h-5 w-5" strokeWidth={2.25} />
        </button>

        <input
          type="number"
          inputMode={allowDecimal ? 'decimal' : 'numeric'}
          step={allowDecimal ? '0.01' : '1'}
          min={min}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlurSave}
          className={`min-h-[48px] w-full rounded-2xl border px-3 text-center text-lg font-extrabold tabular-nums-mono focus:border-[#C8372D] focus:outline-none ${
            highlight
              ? 'border-[#F2A81D] bg-[#FEF4DA]/70 text-[#3B2314] dark:border-[#F7BC46] dark:bg-[#473317]/60 dark:text-[#FFF4E2]'
              : 'border-[#C9A882] bg-[#FFFDF7] text-[#3B2314] dark:border-[#6B4A2E] dark:bg-[#241710] dark:text-[#FFF4E2]'
          }`}
        />

        <button
          type="button"
          onClick={() => adjust(step)}
          className="flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-full border-2 border-[#DCC3A1] bg-[#FFF8EC] text-[#3B2314] active:scale-95 dark:border-[#5C402D] dark:bg-[#241710] dark:text-[#FFF4E2]"
          aria-label={`Sumar ${step} a ${label}`}
        >
          <Plus className="h-5 w-5" strokeWidth={2.25} />
        </button>
      </div>
      {helperText && (
        <p className="mt-1 text-xs font-medium text-[#6B4A2E] dark:text-[#DFC5A6] tabular-nums">
          {helperText}
        </p>
      )}
    </div>
  );
};
