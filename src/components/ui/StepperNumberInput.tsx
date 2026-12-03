import React, { useCallback, useEffect, useRef } from 'react';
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
  errorText?: string | null;
  highlight?: boolean;
  placeholder?: string;
  id?: string;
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
  errorText,
  highlight = false,
  placeholder = '0',
  id,
}) => {
  const valueRef = useRef(value);
  valueRef.current = value;

  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);
  const pointerActiveRef = useRef(false);

  const stopHold = useCallback(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => stopHold, [stopHold]);

  const applyDelta = useCallback(
    (delta: number) => {
      const currentNum = Number(valueRef.current === '' ? 0 : valueRef.current);
      const base = Number.isFinite(currentNum) ? currentNum : 0;
      const raw = Math.max(min, base + delta);
      const next = allowDecimal ? String(Number(raw.toFixed(2))) : String(Math.round(raw));
      valueRef.current = next;
      onChange(next);
    },
    [allowDecimal, min, onChange]
  );

  const handlePointerDown = (delta: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    stopHold();
    pointerActiveRef.current = true;
    applyDelta(delta);
    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        applyDelta(delta);
      }, 95);
    }, 420);
  };

  const handlePointerEnd = () => {
    const wasActive = pointerActiveRef.current;
    stopHold();
    if (wasActive && onBlurSave) {
      window.setTimeout(onBlurSave, 0);
    }
    window.setTimeout(() => {
      pointerActiveRef.current = false;
    }, 60);
  };

  const handleClick = (delta: number) => {
    if (pointerActiveRef.current) return;
    applyDelta(delta);
    if (onBlurSave) {
      window.setTimeout(onBlurSave, 0);
    }
  };

  const inputId = id ?? `stepper-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <div>
      <label
        htmlFor={inputId}
        className="block text-[16px] font-semibold leading-snug text-[#2B1D10] dark:text-[#FFF8EC]"
      >
        {label}
      </label>
      <div className="mt-2 flex items-center gap-2.5">
        <button
          type="button"
          onPointerDown={(e) => handlePointerDown(-step, e)}
          onPointerUp={handlePointerEnd}
          onPointerLeave={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onClick={() => handleClick(-step)}
          className="flex h-[56px] w-[56px] min-h-[56px] min-w-[56px] shrink-0 select-none touch-manipulation items-center justify-center rounded-full border-2 border-[#1F4A2A] bg-[#FFFFFF] text-[#1F4A2A] transition-colors hover:bg-[#EAF5EB] active:scale-95 active:bg-[#D8ECD9] dark:border-[#7CD481] dark:bg-[#261B12] dark:text-[#7CD481] dark:hover:bg-[#1B341E]"
          aria-label={`Restar ${step} a ${label}`}
        >
          <Minus className="h-6 w-6" strokeWidth={2} />
        </button>

        <input
          id={inputId}
          type="number"
          inputMode={allowDecimal ? 'decimal' : 'numeric'}
          pattern={!allowDecimal && min >= 0 ? '[0-9]*' : undefined}
          step={allowDecimal ? '0.01' : '1'}
          min={min}
          value={value}
          placeholder={placeholder}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (!allowDecimal && min >= 0) {
              if (
                e.key === '-' ||
                e.key === '+' ||
                e.key === '.' ||
                e.key === ',' ||
                e.key === 'e' ||
                e.key === 'E'
              ) {
                e.preventDefault();
              }
            }
          }}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlurSave}
          aria-invalid={Boolean(errorText)}
          className={`h-[56px] min-h-[56px] w-full min-w-0 rounded-[16px] border px-3 text-center text-[24px] font-bold tabular-nums placeholder:text-[#8A7358] focus:outline-none dark:placeholder:text-[#B49B7C] ${
            errorText
              ? 'border-[#B3261E] bg-[#FDECEB]/60 text-[#2B1D10] focus:border-[#B3261E] dark:border-[#F27C74] dark:bg-[#4A1D19]/60 dark:text-[#FFF8EC]'
              : highlight
              ? 'border-[#F2A81D] bg-[#FFF1D6]/70 text-[#2B1D10] focus:border-[#1F4A2A] dark:border-[#F5B536] dark:bg-[#3D290D]/60 dark:text-[#FFF8EC]'
              : 'border-[#D4C098] bg-[#FFFFFF] text-[#2B1D10] focus:border-[#1F4A2A] dark:border-[#5C4531] dark:bg-[#1A120B] dark:text-[#FFF8EC] dark:focus:border-[#F2A81D]'
          }`}
        />

        <button
          type="button"
          onPointerDown={(e) => handlePointerDown(step, e)}
          onPointerUp={handlePointerEnd}
          onPointerLeave={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onClick={() => handleClick(step)}
          className="flex h-[56px] w-[56px] min-h-[56px] min-w-[56px] shrink-0 select-none touch-manipulation items-center justify-center rounded-full border-2 border-[#1F4A2A] bg-[#FFFFFF] text-[#1F4A2A] transition-colors hover:bg-[#EAF5EB] active:scale-95 active:bg-[#D8ECD9] dark:border-[#7CD481] dark:bg-[#261B12] dark:text-[#7CD481] dark:hover:bg-[#1B341E]"
          aria-label={`Sumar ${step} a ${label}`}
        >
          <Plus className="h-6 w-6" strokeWidth={2} />
        </button>
      </div>
      {errorText ? (
        <p className="mt-1.5 text-[13px] font-bold text-[#B3261E] dark:text-[#FFDAD6]">
          {errorText}
        </p>
      ) : (
        helperText && (
          <p className="mt-1.5 text-[13px] font-medium text-[#5E4630] tabular-nums dark:text-[#DFCEB4]">
            {helperText}
          </p>
        )
      )}
    </div>
  );
};
