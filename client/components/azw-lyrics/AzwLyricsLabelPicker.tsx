"use client";

import { useEffect, useRef, useState } from "react";
import type { AzwLyricsLabelApi } from "@/lib/api/azw-lyrics";

interface Props {
  labels: AzwLyricsLabelApi[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  onCreateLabel: (name: string) => Promise<AzwLyricsLabelApi | void>;
  placeholder?: string;
}

export function AzwLyricsLabelPicker({ labels, selectedIds, onChange, onCreateLabel, placeholder = "Select labels or type to create new" }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  const selectedLabels = labels.filter((label) => selectedIds.includes(label.id));
  const trimmedInput = inputValue.trim();

  const filteredLabels = labels.filter((label) => label.name.toLowerCase().includes(trimmedInput.toLowerCase()));
  const exactMatchExists = labels.some((label) => label.name.toLowerCase() === trimmedInput.toLowerCase());
  const showCreateOption = trimmedInput.length > 0 && !exactMatchExists;

  const toggleLabel = (labelId: number) => {
    onChange(selectedIds.includes(labelId) ? selectedIds.filter((id) => id !== labelId) : [...selectedIds, labelId]);
    setInputValue("");
  };

  const removeLabel = (labelId: number) => {
    onChange(selectedIds.filter((id) => id !== labelId));
  };

  const handleCreate = async () => {
    if (!trimmedInput || isCreating) return;
    setIsCreating(true);
    try {
      const created = await onCreateLabel(trimmedInput);
      if (created) onChange([...selectedIds, created.id]);
      setInputValue("");
      setIsOpen(false);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <div
        onClick={() => setIsOpen(true)}
        className="flex min-h-[2.75rem] flex-wrap items-center gap-2 rounded-lg border-2 border-gray-300 bg-white px-3 py-2 transition-colors focus-within:border-indigo-500 dark:border-gray-600 dark:bg-gray-700 dark:focus-within:border-indigo-400"
      >
        {selectedLabels.map((label) => (
          <span
            key={label.id}
            className="flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white"
          >
            {label.name}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                removeLabel(label.id);
              }}
              aria-label={`Remove ${label.name}`}
              className="rounded-full hover:bg-white/20"
            >
              <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </span>
        ))}
        <input
          type="text"
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          placeholder={selectedLabels.length === 0 ? placeholder : ""}
          className="min-w-[8rem] flex-1 bg-transparent text-sm text-gray-900 outline-none dark:text-gray-100"
        />
        <svg
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen((open) => !open);
          }}
          className={`h-4 w-4 flex-shrink-0 cursor-pointer text-gray-500 transition-transform dark:text-gray-400 ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {isOpen && (filteredLabels.length > 0 || showCreateOption) && (
        <div className="absolute z-50 mt-1 max-h-60 w-full overflow-auto rounded-lg border-2 border-gray-300 bg-white shadow-lg dark:border-gray-600 dark:bg-gray-700">
          {filteredLabels.map((label) => {
            const selected = selectedIds.includes(label.id);
            return (
              <button
                key={label.id}
                type="button"
                onClick={() => toggleLabel(label.id)}
                className={`flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors ${
                  selected
                    ? "bg-indigo-600 text-white"
                    : "text-gray-900 hover:bg-gray-100 dark:text-gray-100 dark:hover:bg-gray-600"
                }`}
              >
                <span className="flex-1">{label.name}</span>
                {selected && (
                  <svg className="h-4 w-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
              </button>
            );
          })}
          {showCreateOption && (
            <button
              type="button"
              onClick={handleCreate}
              disabled={isCreating}
              className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-indigo-600 hover:bg-gray-100 disabled:opacity-50 dark:text-indigo-400 dark:hover:bg-gray-600"
            >
              <svg className="h-4 w-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v14M5 12h14" />
              </svg>
              {isCreating ? "Creating…" : `Create "${trimmedInput}"`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
