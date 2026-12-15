"use client";

import { useMemo, useRef, useState } from "react";
import { RightDrawer } from "@/components/RightDrawer";

const unescapeToken = (value: string) => value.replace(/\\n/g, "\n").replace(/\\t/g, "\t");
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function removeExtraWhitespace(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
}

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function plainTextToHtml(text: string): string {
  return text
    .split("\n\n")
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("<p><br></p>");
}

interface WhitespaceDraft {
  input: string;
  findText: string;
  replaceWith: string;
  history: string[];
  redoStack: string[];
}

// Persisted across opens/closes at module scope (not per-mount state) so a
// work-in-progress cleanup survives closing this drawer and reopening it later.
let savedDraft: WhitespaceDraft = { input: "", findText: "", replaceWith: "", history: [], redoStack: [] };

interface Props {
  open: boolean;
  onClose: () => void;
  onUseLyrics: (html: string) => void;
}

const headerInputClass =
  "h-8 min-w-0 flex-1 rounded-md border border-gray-300 px-2.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100";
const headerIconButtonClass =
  "flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-white transition-colors disabled:cursor-not-allowed disabled:opacity-40";

export function AzwLyricsRemoveWhitespaceDrawer({ open, onClose, onUseLyrics }: Props) {
  const [input, setInput] = useState(savedDraft.input);
  const [findText, setFindText] = useState(savedDraft.findText);
  const [replaceWith, setReplaceWith] = useState(savedDraft.replaceWith);
  const [history, setHistory] = useState<string[]>(savedDraft.history);
  const [redoStack, setRedoStack] = useState<string[]>(savedDraft.redoStack);
  const backdropRef = useRef<HTMLDivElement>(null);

  const persist = (next: Partial<WhitespaceDraft>) => {
    savedDraft = { input, findText, replaceWith, history, redoStack, ...next };
  };

  const output = useMemo(() => removeExtraWhitespace(input), [input]);
  const searchValue = unescapeToken(findText);
  const searchPattern = useMemo(() => escapeRegExp(searchValue), [searchValue]);
  const highlightedParts = useMemo(
    () => (searchValue ? input.split(new RegExp(`(${searchPattern})`, "gi")) : [input]),
    [input, searchValue, searchPattern]
  );
  const canReplace = searchValue !== "" && highlightedParts.length > 1;

  const handleInputChange = (value: string) => {
    setInput(value);
    persist({ input: value });
  };

  const handleFindTextChange = (value: string) => {
    setFindText(value);
    persist({ findText: value });
  };

  const handleReplaceWithChange = (value: string) => {
    setReplaceWith(value);
    persist({ replaceWith: value });
  };

  const handleReplace = () => {
    if (!canReplace) return;
    const replacement = unescapeToken(replaceWith);
    const nextInput = input.replace(new RegExp(searchPattern, "gi"), () => replacement);
    const nextHistory = [...history, input];
    setHistory(nextHistory);
    setRedoStack([]);
    setInput(nextInput);
    persist({ input: nextInput, history: nextHistory, redoStack: [] });
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    const nextHistory = history.slice(0, -1);
    const nextRedo = [...redoStack, input];
    setRedoStack(nextRedo);
    setInput(previous);
    setHistory(nextHistory);
    persist({ input: previous, history: nextHistory, redoStack: nextRedo });
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const nextRedo = redoStack.slice(0, -1);
    const nextHistory = [...history, input];
    setHistory(nextHistory);
    setInput(next);
    setRedoStack(nextRedo);
    persist({ input: next, history: nextHistory, redoStack: nextRedo });
  };

  const handleClear = () => {
    setInput("");
    setHistory([]);
    setRedoStack([]);
    persist({ input: "", history: [], redoStack: [] });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(output);
    } catch {
      window.alert("Could not copy to the clipboard.");
    }
  };

  const handleUseLyrics = () => {
    if (!output) return;
    onUseLyrics(plainTextToHtml(output));
    onClose();
  };

  return (
    <RightDrawer
      open={open}
      onClose={onClose}
      title="Whitespace"
      width="5xl"
      stackLevel={1}
      actions={
        <>
          <input
            type="text"
            value={findText}
            onChange={(e) => handleFindTextChange(e.target.value)}
            placeholder="Text to replace"
            aria-label="Text to replace"
            className={headerInputClass}
          />
          <input
            type="text"
            value={replaceWith}
            onChange={(e) => handleReplaceWithChange(e.target.value)}
            placeholder="Replace with"
            aria-label="Replace with"
            className={headerInputClass}
          />
          <button
            type="button"
            onClick={handleReplace}
            disabled={!canReplace}
            title="Replace all"
            aria-label="Replace all"
            className={`${headerIconButtonClass} bg-indigo-600 hover:bg-indigo-700`}
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 7h12m0 0l-4-4m4 4l-4 4M16 17H4m0 0l4-4m-4 4l4 4"
              />
            </svg>
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            title="Undo replace"
            aria-label="Undo replace"
            className={`${headerIconButtonClass} bg-gray-500 hover:bg-gray-600`}
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
            </svg>
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            title="Redo replace"
            aria-label="Redo replace"
            className={`${headerIconButtonClass} bg-gray-500 hover:bg-gray-600`}
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 10H11a8 8 0 00-8 8v2M21 10l-6 6m6-6l-6-6" />
            </svg>
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="flex flex-col">
          <label className="mb-2 block text-sm font-semibold text-indigo-700 dark:text-gray-300">Text</label>
          <div className="relative min-h-[32rem] flex-1 rounded-lg border-2 border-gray-300 bg-white focus-within:border-blue-500 dark:border-gray-600 dark:bg-gray-700 dark:focus-within:border-blue-400">
            <div
              ref={backdropRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-y-scroll whitespace-pre-wrap break-words p-3 text-base leading-normal text-transparent"
            >
              {highlightedParts.map((part, index) =>
                index % 2 === 1 ? (
                  <mark key={index} className="rounded-sm bg-yellow-300 text-transparent dark:bg-yellow-500/70">
                    {part}
                  </mark>
                ) : (
                  <span key={index}>{part}</span>
                )
              )}
              {"\n"}
            </div>
            <textarea
              className="absolute inset-0 h-full w-full resize-none overflow-y-scroll whitespace-pre-wrap break-words bg-transparent p-3 text-base leading-normal text-gray-900 outline-none dark:text-gray-100"
              value={input}
              onChange={(e) => handleInputChange(e.target.value)}
              onScroll={(e) => {
                if (backdropRef.current) backdropRef.current.scrollTop = e.currentTarget.scrollTop;
              }}
              placeholder="Paste text here"
              autoFocus
            />
          </div>
        </div>
        <div className="flex flex-col">
          <label className="mb-2 block text-sm font-semibold text-indigo-700 dark:text-gray-300">Trimmed text</label>
          <textarea
            className="min-h-[32rem] flex-1 resize-none rounded-lg border-2 border-gray-300 bg-white p-3 text-gray-900 outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
            value={output}
            readOnly
            placeholder="Result appears here"
          />
        </div>
      </div>

      <div className="mt-4 flex justify-end gap-2 border-t border-gray-200 pt-3 dark:border-gray-700">
        <button
          type="button"
          onClick={handleClear}
          disabled={!input}
          className="rounded-md border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={handleCopy}
          disabled={!output}
          className="rounded-md border border-gray-300 px-4 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
        >
          Copy
        </button>
        <button
          type="button"
          onClick={handleUseLyrics}
          disabled={!output}
          className="rounded-md bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          Use lyrics
        </button>
      </div>
    </RightDrawer>
  );
}
