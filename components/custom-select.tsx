'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface CustomSelectOption {
  value: string;
  label: string;
  description?: string;
  meta?: string;
  color?: string;
  icon?: ReactNode;
  disabled?: boolean;
}

interface CustomSelectProps {
  id?: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyText?: string;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'default' | 'subtle' | 'sidebar';
  disabled?: boolean;
  className?: string;
  menuMinWidth?: number;
  align?: 'left' | 'right';
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

export function CustomSelect({
  id,
  value,
  options,
  onChange,
  placeholder = 'Select...',
  ariaLabel,
  ariaLabelledBy,
  searchable,
  searchPlaceholder = 'Filter options...',
  emptyText = 'No options found',
  size = 'sm',
  variant = 'default',
  disabled = false,
  className = '',
  menuMinWidth,
  align = 'left',
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);
  const [isCompactViewport, setIsCompactViewport] = useState(false);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const shouldSearch = searchable ?? options.length > 7;
  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) =>
      `${opt.label} ${opt.description || ''} ${opt.meta || ''}`.toLowerCase().includes(q)
    );
  }, [options, query]);

  const computeCoords = useCallback(() => {
    if (typeof window === 'undefined' || !triggerRef.current) return;
    const compact = window.innerWidth < 640;
    setIsCompactViewport(compact);
    if (compact) return;

    const rect = triggerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const gap = 6;
    const desiredWidth = Math.max(rect.width, menuMinWidth || 0);
    const width = Math.min(desiredWidth, viewportW - 16);

    const spaceBelow = viewportH - rect.bottom - gap - 12;
    const spaceAbove = rect.top - gap - 12;
    const openUpward = spaceBelow < 200 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(140, Math.min(320, openUpward ? spaceAbove : spaceBelow));

    let left = align === 'right' ? rect.right - width : rect.left;
    if (left + width > viewportW - 8) left = viewportW - width - 8;
    if (left < 8) left = 8;

    const top = openUpward ? rect.top - gap : rect.bottom + gap;
    setCoords({
      top,
      left,
      width,
      maxHeight,
      placement: openUpward ? 'top' : 'bottom',
    });
  }, [align, menuMinWidth]);

  useLayoutEffect(() => {
    if (!open) return;
    computeCoords();
  }, [open, computeCoords]);

  const closeMenu = useCallback(() => {
    setOpen(false);
    setQuery('');
  }, []);

  const openMenu = useCallback(() => {
    const idx = options.findIndex((o) => o.value === value && !o.disabled);
    setActiveIndex(idx >= 0 ? idx : 0);
    setQuery('');
    setOpen(true);
  }, [options, value]);

  useEffect(() => {
    if (!open) return;

    const handleResizeOrScroll = () => computeCoords();
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu();
    };
    const handleKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeMenu();
        triggerRef.current?.focus();
      }
    };

    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey, true);

    return () => {
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey, true);
    };
  }, [open, computeCoords, closeMenu]);

  useEffect(() => {
    if (!open || !shouldSearch) return;
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, shouldSearch]);

  const selectValue = (opt: CustomSelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    closeMenu();
    triggerRef.current?.focus();
  };

  const moveHighlight = (delta: number) => {
    if (filteredOptions.length === 0) return;
    let next = activeIndex;
    for (let i = 0; i < filteredOptions.length; i++) {
      next = (next + delta + filteredOptions.length) % filteredOptions.length;
      if (!filteredOptions[next].disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveHighlight(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveHighlight(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(filteredOptions.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredOptions[activeIndex];
      if (target && !target.disabled) selectValue(target);
    } else if (e.key === 'Tab') {
      closeMenu();
    }
  };

  const sizeClasses =
    size === 'xs'
      ? 'min-h-[34px] md:min-h-[30px] px-2 py-1 text-xs'
      : size === 'md'
        ? 'min-h-[42px] px-3 py-2 text-sm'
        : 'min-h-[38px] md:min-h-[32px] px-2.5 py-1.5 text-xs';

  const variantClasses =
    variant === 'sidebar'
      ? 'border-[#DFE1E6] bg-white hover:border-[#B3BAC5] hover:bg-[#FAFBFC] shadow-[0_1px_1px_rgba(9,30,66,0.04)]'
      : variant === 'subtle'
        ? 'border-[#DFE1E6] bg-[#F7F8F9] hover:bg-[#EBECF0]/70 hover:border-[#C1C7D0]'
        : 'border-[#DFE1E6] bg-white hover:border-[#B3BAC5] hover:bg-[#FAFBFC]';

  const renderOptionsList = () => (
    <>
      {shouldSearch ? (
        <div className="border-b border-[#EBECF0] p-2 shrink-0">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#626F86]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full rounded-md border border-[#DFE1E6] bg-[#F7F8F9] py-1.5 pl-8 pr-2.5 text-xs text-[#172B4D] placeholder:text-[#8590A2] focus:border-[#0C66E4] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      ) : null}

      <div
        id={listboxId}
        role="listbox"
        aria-label={ariaLabel || placeholder}
        className="board-scroll overflow-y-auto p-1.5 space-y-0.5"
        style={isCompactViewport ? { maxHeight: '52dvh' } : { maxHeight: coords?.maxHeight || 280 }}
      >
        {filteredOptions.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-[#626F86]">{emptyText}</div>
        ) : (
          filteredOptions.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isActive = idx === activeIndex;
            return (
              <button
                key={`${opt.value}-${idx}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => selectValue(opt)}
                className={`flex w-full min-h-[40px] sm:min-h-[34px] items-center justify-between gap-2.5 rounded-md px-2.5 py-1.5 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-[#E9F2FF] text-[#09326C]'
                    : isActive
                      ? 'bg-[#F1F2F4] text-[#172B4D]'
                      : 'text-[#172B4D] hover:bg-[#F7F8F9]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0 flex-1">
                  {opt.color ? (
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: opt.color }}
                    />
                  ) : null}
                  {opt.icon ? <span className="shrink-0">{opt.icon}</span> : null}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-xs sm:text-[13px] ${isSelected ? 'font-semibold' : 'font-medium'}`}>
                      {opt.label}
                    </span>
                    {opt.description ? (
                      <span className="block truncate text-[11px] text-[#626F86]">
                        {opt.description}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  {opt.meta ? (
                    <span className="font-mono text-[11px] text-[#626F86] tabular-nums">
                      {opt.meta}
                    </span>
                  ) : null}
                  {isSelected ? (
                    <Check className="h-3.5 w-3.5 text-[#0C66E4] shrink-0" aria-hidden="true" />
                  ) : null}
                </span>
              </button>
            );
          })
        )}
      </div>
    </>
  );

  const portalMenu =
    open && typeof document !== 'undefined'
      ? createPortal(
          isCompactViewport ? (
            <div
              className="fixed inset-0 z-[70] flex items-end bg-[#091E42]/45"
              onClick={(e) => {
                if (e.target === e.currentTarget) closeMenu();
              }}
            >
              <div
                ref={menuRef}
                className="flex w-full flex-col rounded-t-xl border-t border-[#E2E5E9] bg-white shadow-2xl pb-safe"
              >
                <div className="flex items-center justify-between border-b border-[#EBECF0] px-4 py-3">
                  <span className="text-sm font-bold text-[#172B4D]">
                    {ariaLabel || placeholder}
                  </span>
                  <button
                    type="button"
                    onClick={closeMenu}
                    aria-label="Close selector"
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md text-[#626F86] hover:bg-[#F1F2F4] cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {renderOptionsList()}
              </div>
            </div>
          ) : coords ? (
            <div
              ref={menuRef}
              style={{
                position: 'fixed',
                top: coords.placement === 'bottom' ? coords.top : undefined,
                bottom:
                  coords.placement === 'top' && typeof window !== 'undefined'
                    ? window.innerHeight - coords.top
                    : undefined,
                left: coords.left,
                width: coords.width,
              }}
              className="z-[70] flex flex-col overflow-hidden rounded-lg border border-[#DFE1E6] bg-white shadow-[0_8px_24px_rgba(9,30,66,0.16)]"
            >
              {renderOptionsList()}
            </div>
          ) : null,
          document.body
        )
      : null;

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2 rounded-md border font-medium text-[#172B4D] transition-colors focus:border-[#0C66E4] focus:outline-none focus:ring-2 focus:ring-[#0C66E4]/20 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${sizeClasses} ${variantClasses} ${
          open ? 'border-[#0C66E4] ring-2 ring-[#0C66E4]/15' : ''
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1 text-left">
          {selectedOption?.color ? (
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-xs shrink-0"
              style={{ backgroundColor: selectedOption.color }}
            />
          ) : null}
          {selectedOption?.icon ? <span className="shrink-0">{selectedOption.icon}</span> : null}
          <span className={`truncate ${selectedOption ? 'text-[#172B4D]' : 'text-[#8590A2]'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        {selectedOption?.meta && variant === 'sidebar' ? (
          <span className="font-mono text-[11px] font-semibold text-[#626F86] shrink-0">
            {selectedOption.meta}
          </span>
        ) : null}
        <ChevronDown
          className={`h-3.5 w-3.5 text-[#626F86] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#0C66E4]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {portalMenu}
    </div>
  );
}
