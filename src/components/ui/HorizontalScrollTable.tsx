import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';

interface HorizontalScrollTableProps {
  children: React.ReactNode;
  className?: string;
  hintLabel?: string;
}

/**
 * Envuelve tablas anchas y muestra una pista visual + degradado en el borde derecho
 * únicamente cuando la tabla se desborda horizontalmente en el dispositivo.
 */
export const HorizontalScrollTable: React.FC<HorizontalScrollTableProps> = ({
  children,
  className = '',
  hintLabel = 'Desliza la tabla para ver más columnas',
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);

  const measure = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const overflow = el.scrollWidth - el.clientWidth > 4;
    setHasOverflow(overflow);
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    measure();
    const el = scrollRef.current;
    if (!el) return;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) {
      ro.observe(el);
      if (el.firstElementChild) ro.observe(el.firstElementChild);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure, children]);

  return (
    <div className={className}>
      {hasOverflow && (
        <div className="mb-1.5 flex items-center justify-end gap-1 px-1 text-[13px] font-semibold text-[#5E4630] dark:text-[#DFCEB4]">
          <span>{hintLabel}</span>
          <ChevronRight className="h-4 w-4 shrink-0 text-[#1F4A2A] dark:text-[#7CD481]" strokeWidth={2} />
        </div>
      )}
      <div className="relative">
        <div
          ref={scrollRef}
          onScroll={measure}
          className="overflow-x-auto scroll-smooth"
        >
          {children}
        </div>
        {canScrollLeft && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF]/80 to-transparent dark:from-[#261B12] dark:via-[#261B12]/80"
          />
        )}
        {canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#FFFFFF] via-[#FFFFFF]/85 to-transparent dark:from-[#261B12] dark:via-[#261B12]/85"
          />
        )}
      </div>
    </div>
  );
};
