"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface SearchableSelectOption {
  value: string | number;
  label: string;
  searchText?: string; // Optional additional text to search in
}

function optionValuesEqual(a: string | number, b: string | number): boolean {
  return String(a) === String(b);
}

interface SearchableSelectProps {
  options: SearchableSelectOption[];
  value: string | number;
  onChange: (value: string | number) => void;
  placeholder?: string;
  /** @deprecated unused now that typing happens directly in the field; kept so existing call sites don't need updating. */
  searchPlaceholder?: string;
  required?: boolean;
  className?: string;
  disabled?: boolean;
  onCreateNew?: (searchTerm: string) => void; // Callback when "Create new" option is clicked
  createNewLabel?: (searchTerm: string) => string; // Custom label for create new option
  allowClear?: boolean; // Allow clearing the selected value
  /**
   * when-no-results: show Create only if the filter matches nothing (default).
   * when-no-exact-match: show Create when the typed text is non-empty and no option label equals it (case-insensitive), even if there are partial matches.
   */
  creatableMode?: "when-no-results" | "when-no-exact-match";
  /**
   * Always list the Create option as the first entry (even before anything is typed), followed by the existing options. It is hidden only when the typed text exactly matches an existing option. Overrides `creatableMode`.
   */
  createNewFirst?: boolean;
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "Select an option",
  required = false,
  className = "",
  disabled = false,
  onCreateNew,
  createNewLabel,
  allowClear = false,
  creatableMode = "when-no-results",
  createNewFirst = false,
}: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [hasTyped, setHasTyped] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [dropdownPosition, setDropdownPosition] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
  }>({ top: 0, left: 0, width: 0, maxHeight: 240 });
  /** Below sidebar (z-40) and header (z-50) on normal pages; above whatever
   * dialog/drawer it's nested in otherwise - read from the ambient
   * ancestor's actual resolved z-index rather than a guessed constant, so
   * this works at any Dialog or RightDrawer stackLevel depth. */
  const [dropdownZIndex, setDropdownZIndex] = useState<number>(30);

  const selectedOption = options.find((opt) => optionValuesEqual(opt.value, value));

  // Keep the field's text in sync with the externally-controlled value
  // whenever the dropdown is closed (so we never clobber in-progress typing).
  useEffect(() => {
    if (!isOpen) {
      const opt = options.find((o) => optionValuesEqual(o.value, value));
      setInputValue(opt ? opt.label : "");
      setHasTyped(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, isOpen]);

  // Only filter once the user has actually typed something - opening the
  // field should show the full list even though it currently displays the
  // selected option's label.
  const effectiveSearch = hasTyped ? inputValue : "";
  const filteredOptions = options.filter((option) => {
    if (!effectiveSearch) return true;
    const searchLower = effectiveSearch.toLowerCase();
    const labelMatch = option.label.toLowerCase().includes(searchLower);
    const searchTextMatch = option.searchText
      ? option.searchText.toLowerCase().includes(searchLower)
      : false;
    return labelMatch || searchTextMatch;
  });

  const trimmedSearch = effectiveSearch.trim();
  const exactLabelMatch =
    trimmedSearch.length > 0 &&
    options.some((o) => o.label.toLowerCase() === trimmedSearch.toLowerCase());

  const showCreateNew =
    !!onCreateNew &&
    (createNewFirst
      ? !exactLabelMatch
      : trimmedSearch.length > 0 &&
        (creatableMode === "when-no-exact-match" ? !exactLabelMatch : filteredOptions.length === 0));
  const createFirst = showCreateNew && createNewFirst;
  const optionOffset = createFirst ? 1 : 0;
  const createIndex = createFirst ? 0 : filteredOptions.length;

  const runCreateNew = () => {
    if (!onCreateNew) return;
    onCreateNew(effectiveSearch);
    setIsOpen(false);
    setHasTyped(false);
    setFocusedIndex(-1);
  };

  const createNewOption = (
    <li
      role="option"
      onClick={runCreateNew}
      onMouseEnter={() => setFocusedIndex(createIndex)}
      className={`cursor-pointer rounded-md px-3 py-2 text-sm transition-colors ${
        focusedIndex === createIndex
          ? "bg-green-100 text-green-900 dark:bg-green-900/30 dark:text-green-100"
          : "text-green-700 hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-900/20"
      }`}
    >
      <span className="font-medium">
        {createNewLabel
          ? createNewLabel(effectiveSearch)
          : effectiveSearch
            ? `Create "${effectiveSearch}"`
            : "Create new"}
      </span>
    </li>
  );

  // Update dropdown position when opened
  useEffect(() => {
    if (isOpen && containerRef.current) {
      const dialogAncestor = containerRef.current.closest('[role="dialog"]') as HTMLElement | null;
      if (dialogAncestor) {
        const ambientZ = parseInt(window.getComputedStyle(dialogAncestor).zIndex, 10);
        setDropdownZIndex(Number.isFinite(ambientZ) ? ambientZ + 10 : 300);
      } else {
        setDropdownZIndex(30);
      }

      const updatePosition = () => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;

        const viewportMargin = 8;
        const preferredHeight = 240; // matches the options list's max-h-60
        const spaceBelow = window.innerHeight - rect.bottom - viewportMargin;
        const spaceAbove = rect.top - viewportMargin;
        // Flip to open upward if there isn't enough room below but there's
        // more room above - otherwise the dropdown (and its "Create" option)
        // can run off the bottom of the viewport/drawer and become
        // unreachable instead of just shorter.
        const openAbove = spaceBelow < preferredHeight && spaceAbove > spaceBelow;
        const availableHeight = Math.max(120, openAbove ? spaceAbove : spaceBelow);

        setDropdownPosition({
          top: openAbove ? undefined : rect.bottom + 4,
          bottom: openAbove ? window.innerHeight - rect.top + 4 : undefined,
          left: rect.left,
          width: rect.width,
          maxHeight: Math.min(preferredHeight, availableHeight),
        });
      };

      updatePosition();
      window.addEventListener("scroll", updatePosition, true);
      window.addEventListener("resize", updatePosition);

      return () => {
        window.removeEventListener("scroll", updatePosition, true);
        window.removeEventListener("resize", updatePosition);
      };
    }
  }, [isOpen]);

  const revertToSelection = () => {
    const opt = options.find((o) => optionValuesEqual(o.value, value));
    setInputValue(opt ? opt.label : "");
    setHasTyped(false);
    setFocusedIndex(-1);
  };

  // Close dropdown when clicking outside - discarding any unselected typing.
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const isClickInsideContainer = containerRef.current?.contains(target);
      const isClickInsideDropdown = dropdownRef.current?.contains(target);

      if (!isClickInsideContainer && !isClickInsideDropdown) {
        setIsOpen(false);
        revertToSelection();
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, value, options]);

  // Handle keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const maxIndex = filteredOptions.length + (showCreateNew ? 1 : 0) - 1;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedIndex((prev) => (prev < maxIndex ? prev + 1 : prev));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedIndex((prev) => (prev > 0 ? prev - 1 : -1));
      } else if (e.key === "Enter" && focusedIndex >= 0) {
        e.preventDefault();
        if (showCreateNew && focusedIndex === createIndex) {
          runCreateNew();
        } else {
          const option = filteredOptions[focusedIndex - optionOffset];
          if (option) {
            handleSelect(option.value);
          }
        }
      } else if (e.key === "Escape") {
        setIsOpen(false);
        revertToSelection();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, focusedIndex, filteredOptions, onChange, showCreateNew, onCreateNew, effectiveSearch]);

  // Scroll focused item into view
  useEffect(() => {
    if (focusedIndex >= 0 && listRef.current) {
      const totalItems = filteredOptions.length + (showCreateNew ? 1 : 0);
      if (focusedIndex < totalItems) {
        const focusedElement = listRef.current.children[focusedIndex] as HTMLElement;
        if (focusedElement) {
          focusedElement.scrollIntoView({
            block: "nearest",
            behavior: "smooth",
          });
        }
      }
    }
  }, [focusedIndex, filteredOptions.length, showCreateNew]);

  const handleSelect = (optionValue: string | number) => {
    onChange(optionValue);
    const opt = options.find((o) => optionValuesEqual(o.value, optionValue));
    setInputValue(opt ? opt.label : "");
    setHasTyped(false);
    setIsOpen(false);
    setFocusedIndex(-1);
  };

  const handleFocus = () => {
    if (disabled) return;
    setIsOpen(true);
    setTimeout(() => {
      inputRef.current?.select();
    }, 0);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled || required) return;
    onChange(typeof value === "number" ? 0 : "");
    setInputValue("");
    setHasTyped(false);
    setIsOpen(false);
    setFocusedIndex(-1);
  };

  const canClear = allowClear && !required && selectedOption && !disabled;

  return (
    <div ref={containerRef} className={`relative z-0 ${className}`}>
      {/* Trigger / search field - typing here filters the dropdown directly */}
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value);
            setHasTyped(true);
            setIsOpen(true);
            setFocusedIndex(-1);
          }}
          onFocus={handleFocus}
          onClick={() => {
            if (!disabled) setIsOpen(true);
          }}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          className={`w-full rounded-lg border border-zinc-300 bg-white px-4 py-2 pr-9 text-zinc-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 ${
            disabled ? "cursor-not-allowed opacity-50" : ""
          }`}
        />
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center gap-1 pr-2">
          {canClear && (
            <button
              type="button"
              onClick={handleClear}
              className="pointer-events-auto rounded p-0.5 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
              aria-label="Clear selection"
            >
              <svg
                className="h-4 w-4 text-zinc-500 dark:text-zinc-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          )}
          <svg
            className={`h-5 w-5 text-zinc-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>

      {/* Dropdown - Rendered via Portal */}
      {isOpen && typeof document !== "undefined" && createPortal(
        <div
          ref={dropdownRef}
          className="fixed flex flex-col rounded-lg border border-zinc-300 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-800"
          style={{
            top: dropdownPosition.top !== undefined ? `${dropdownPosition.top}px` : undefined,
            bottom: dropdownPosition.bottom !== undefined ? `${dropdownPosition.bottom}px` : undefined,
            left: `${dropdownPosition.left}px`,
            width: `${dropdownPosition.width}px`,
            maxHeight: `${dropdownPosition.maxHeight}px`,
            zIndex: dropdownZIndex,
          }}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {/* Options List */}
          <ul
            ref={listRef}
            className="min-h-0 flex-1 overflow-auto p-1"
            role="listbox"
          >
            {filteredOptions.length === 0 && !showCreateNew ? (
              <li className="px-3 py-2 text-sm text-zinc-500 dark:text-zinc-400">
                No options found
              </li>
            ) : (
              <>
                {createFirst && createNewOption}
                {filteredOptions.map((option, optionIdx) => {
                  const index = optionIdx + optionOffset;
                  return (
                  <li
                    key={String(option.value)}
                    role="option"
                    aria-selected={optionValuesEqual(value, option.value)}
                    onClick={() => handleSelect(option.value)}
                    onMouseEnter={() => setFocusedIndex(index)}
                    className={`cursor-pointer rounded-md px-3 py-2 text-sm transition-colors ${
                      optionValuesEqual(value, option.value)
                        ? "bg-blue-100 text-blue-900 dark:bg-blue-900/30 dark:text-blue-100"
                        : focusedIndex === index
                        ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-700 dark:text-zinc-100"
                        : "text-zinc-900 hover:bg-zinc-50 dark:text-zinc-100 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {option.label}
                  </li>
                  );
                })}
                {showCreateNew && !createFirst && createNewOption}
              </>
            )}
          </ul>
        </div>,
        document.body
      )}

      {/* Hidden input for form validation */}
      {required && (
        <input
          type="hidden"
          value={value || ""}
          required={required}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
