"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { RightDrawer } from "@/components/RightDrawer";
import { RowActionsMenu } from "@/components/azw-books/RowActionsMenu";
import { LeetCodeAlgorithmPicker } from "@/components/developer-growth/LeetCodeAlgorithmPicker";
import {
  useCreateLeetCodeAlgorithm,
  useCreateLeetCodeQuestion,
  useDeleteLeetCodeQuestion,
  useLeetCodeAlgorithms,
  useLeetCodeQuestions,
  useUpdateLeetCodeQuestion,
} from "@/lib/hooks/use-leetcode";
import type { LeetCodeDifficulty, LeetCodeQuestionApi } from "@/lib/api/leetcode";

const DIFFICULTY_OPTIONS: { value: LeetCodeDifficulty; label: string }[] = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

const DIFFICULTY_BADGE_CLASS: Record<LeetCodeDifficulty, string> = {
  easy: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  medium: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  hard: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
};

function difficultyLabel(difficulty: LeetCodeDifficulty): string {
  return DIFFICULTY_OPTIONS.find((o) => o.value === difficulty)?.label ?? difficulty;
}

const SEARCH_DEBOUNCE_MS = 400;

function HighlightStarButton({ highlighted, onClick }: { highlighted: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={highlighted ? "Remove highlight" : "Highlight"}
      aria-pressed={highlighted}
      className="flex-shrink-0 rounded p-0.5 text-zinc-300 hover:text-yellow-500 dark:text-zinc-600 dark:hover:text-yellow-400"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        className={`h-5 w-5 ${highlighted ? "fill-yellow-400 text-yellow-500" : "fill-none"}`}
        stroke="currentColor"
        strokeWidth={1.5}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.563.563 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z"
        />
      </svg>
    </button>
  );
}

type SortOption =
  | "default"
  | "name_asc"
  | "name_desc"
  | "reviewed_newest"
  | "reviewed_oldest"
  | "difficulty_asc"
  | "difficulty_desc";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "default", label: "Sort: Highlighted first" },
  { value: "name_asc", label: "Sort: Name (A–Z)" },
  { value: "name_desc", label: "Sort: Name (Z–A)" },
  { value: "reviewed_newest", label: "Sort: Date reviewed (newest)" },
  { value: "reviewed_oldest", label: "Sort: Date reviewed (oldest)" },
  { value: "difficulty_asc", label: "Sort: Difficulty (Easy → Hard)" },
  { value: "difficulty_desc", label: "Sort: Difficulty (Hard → Easy)" },
];

const DIFFICULTY_ORDER: Record<LeetCodeDifficulty, number> = {
  easy: 0,
  medium: 1,
  hard: 2,
};

function LeetCodeQuestionForm({
  open,
  onClose,
  question,
}: {
  open: boolean;
  onClose: () => void;
  question: LeetCodeQuestionApi | null;
}) {
  const isEdit = Boolean(question);
  const createQuestion = useCreateLeetCodeQuestion();
  const updateQuestion = useUpdateLeetCodeQuestion();
  const { data: algorithms } = useLeetCodeAlgorithms();
  const createAlgorithm = useCreateLeetCodeAlgorithm();

  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [difficulty, setDifficulty] = useState<LeetCodeDifficulty>("easy");
  const [algorithmIds, setAlgorithmIds] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(question?.name ?? "");
    setUrl(question?.url ?? "");
    setDifficulty(question?.difficulty ?? "easy");
    setAlgorithmIds(question?.algorithms.map((a) => a.id) ?? []);
    setError(null);
  }, [open, question]);

  const handleCreateAlgorithm = async (name: string) => {
    try {
      return await createAlgorithm.mutateAsync(name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add algorithm");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !url.trim()) {
      setError("Name and URL are required");
      return;
    }

    const data = { name: name.trim(), url: url.trim(), difficulty, algorithm_ids: algorithmIds };

    try {
      if (isEdit && question) {
        await updateQuestion.mutateAsync({
          questionId: question.id,
          data: { ...data, is_reviewed: question.is_reviewed, is_highlighted: question.is_highlighted },
        });
      } else {
        await createQuestion.mutateAsync(data);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save question");
    }
  };

  const isSaving = createQuestion.isPending || updateQuestion.isPending;

  return (
    <RightDrawer
      open={open}
      onClose={onClose}
      title={isEdit ? "Edit question" : "Add question"}
      actions={
        <button
          type="submit"
          form="leetcode-question-form"
          disabled={isSaving}
          className="flex-shrink-0 rounded-md bg-indigo-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {isSaving ? "Saving…" : isEdit ? "Save changes" : "Add question"}
        </button>
      }
    >
      <form id="leetcode-question-form" onSubmit={handleSubmit} className="flex flex-col gap-4 p-4">
        {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

        <div>
          <label className="mb-2 block text-sm font-semibold text-indigo-700 dark:text-gray-300">Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Two Sum"
            className="h-10 w-full rounded-md border border-gray-300 px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold text-indigo-700 dark:text-gray-300">URL</label>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://leetcode.com/problems/..."
            className="h-10 w-full rounded-md border border-gray-300 px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold text-indigo-700 dark:text-gray-300">Difficulty</label>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as LeetCodeDifficulty)}
            className="h-10 w-full rounded-md border border-gray-300 px-3 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-700 dark:text-gray-100"
          >
            {DIFFICULTY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold text-indigo-700 dark:text-gray-300">Algorithms</label>
          <LeetCodeAlgorithmPicker
            algorithms={algorithms ?? []}
            selectedIds={algorithmIds}
            onChange={setAlgorithmIds}
            onCreateAlgorithm={handleCreateAlgorithm}
          />
        </div>
      </form>
    </RightDrawer>
  );
}

export function LeetCodeTrackerContent() {
  const { data: questions, isLoading } = useLeetCodeQuestions();
  const updateQuestion = useUpdateLeetCodeQuestion();
  const deleteQuestion = useDeleteLeetCodeQuestion();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<LeetCodeQuestionApi | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortOption, setSortOption] = useState<SortOption>("default");
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setDebouncedSearch(value);
      searchDebounceRef.current = null;
    }, SEARCH_DEBOUNCE_MS);
  };

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  const reviewedCount = useMemo(() => (questions ?? []).filter((q) => q.is_reviewed).length, [questions]);

  const visibleQuestions = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const filtered = (questions ?? []).filter(
      (item) => !q || item.name.toLowerCase().includes(q) || item.url.toLowerCase().includes(q)
    );

    if (sortOption === "default") return filtered;

    const sorted = [...filtered];
    if (sortOption === "name_asc") {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortOption === "name_desc") {
      sorted.sort((a, b) => b.name.localeCompare(a.name));
    } else if (sortOption === "reviewed_newest" || sortOption === "reviewed_oldest") {
      const direction = sortOption === "reviewed_newest" ? 1 : -1;
      sorted.sort((a, b) => {
        if (!a.reviewed_at && !b.reviewed_at) return 0;
        if (!a.reviewed_at) return 1;
        if (!b.reviewed_at) return -1;
        return direction * (new Date(b.reviewed_at).getTime() - new Date(a.reviewed_at).getTime());
      });
    } else if (sortOption === "difficulty_asc") {
      sorted.sort((a, b) => DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty]);
    } else if (sortOption === "difficulty_desc") {
      sorted.sort((a, b) => DIFFICULTY_ORDER[b.difficulty] - DIFFICULTY_ORDER[a.difficulty]);
    }
    return sorted;
  }, [questions, debouncedSearch, sortOption]);

  const openAdd = () => {
    setEditingQuestion(null);
    setIsFormOpen(true);
  };

  const openEdit = (question: LeetCodeQuestionApi) => {
    setEditingQuestion(question);
    setIsFormOpen(true);
  };

  const toggleReviewed = (question: LeetCodeQuestionApi) => {
    updateQuestion.mutate({
      questionId: question.id,
      data: {
        name: question.name,
        url: question.url,
        difficulty: question.difficulty,
        is_reviewed: !question.is_reviewed,
        is_highlighted: question.is_highlighted,
        algorithm_ids: question.algorithms.map((a) => a.id),
      },
    });
  };

  const toggleHighlighted = (question: LeetCodeQuestionApi) => {
    updateQuestion.mutate({
      questionId: question.id,
      data: {
        name: question.name,
        url: question.url,
        difficulty: question.difficulty,
        is_reviewed: question.is_reviewed,
        is_highlighted: !question.is_highlighted,
        algorithm_ids: question.algorithms.map((a) => a.id),
      },
    });
  };

  const handleDelete = (question: LeetCodeQuestionApi) => {
    if (typeof window !== "undefined" && !window.confirm(`Delete "${question.name}"?`)) return;
    deleteQuestion.mutate(question.id);
  };

  const rowActionsMenu = (q: LeetCodeQuestionApi) => (
    <RowActionsMenu
      ariaLabel={`Actions for ${q.name}`}
      items={[
        { label: "Edit", onClick: () => openEdit(q) },
        { label: "Delete", onClick: () => handleDelete(q), danger: true },
      ]}
    />
  );

  return (
    <div className="container mx-auto px-4 pb-8 pt-3 md:px-6 md:pb-12 md:pt-4">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <input
          type="search"
          value={searchInput}
          onChange={(e) => handleSearchChange(e.target.value)}
          placeholder="Search by name or URL…"
          className="h-9 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:flex-1"
        />
        <div className="flex items-center gap-2">
          <select
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value as SortOption)}
            className="h-9 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100 sm:w-56"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={openAdd}
            className="h-9 flex-shrink-0 rounded-lg bg-blue-600 px-3 text-sm font-semibold text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            + Add question
          </button>
        </div>
      </div>

      <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
        {questions ? `${reviewedCount} of ${questions.length} reviewed` : ""}
      </p>

      {isLoading ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
      ) : !questions || questions.length === 0 ? (
        <div className="rounded-lg border border-zinc-200 bg-white p-6 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-zinc-600 dark:text-zinc-400">No questions tracked yet.</p>
        </div>
      ) : visibleQuestions.length === 0 ? (
        <div className="rounded-lg border border-zinc-200 bg-white p-6 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-zinc-600 dark:text-zinc-400">No questions match your search.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2 md:hidden">
            {visibleQuestions.map((q) => (
              <div
                key={q.id}
                className={`divide-y divide-zinc-100 rounded-lg border p-3 dark:divide-zinc-800 ${
                  q.is_highlighted
                    ? "border-yellow-300 bg-yellow-100 dark:border-yellow-700 dark:bg-yellow-900/30"
                    : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={q.is_reviewed}
                      onChange={() => toggleReviewed(q)}
                      aria-label="Reviewed"
                      className="h-5 w-5 flex-shrink-0 rounded border-gray-300 text-indigo-600 dark:border-gray-600"
                    />
                    <HighlightStarButton highlighted={q.is_highlighted} onClick={() => toggleHighlighted(q)} />
                    <a
                      href={q.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-w-0 truncate text-sm font-semibold text-zinc-900 hover:underline dark:text-zinc-100"
                    >
                      {q.name}
                    </a>
                  </div>
                  <div className="flex flex-shrink-0 items-center">{rowActionsMenu(q)}</div>
                </div>
                <div className="flex items-center justify-between py-2 text-sm">
                  <span className="text-zinc-500 dark:text-zinc-400">Difficulty</span>
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${DIFFICULTY_BADGE_CLASS[q.difficulty]}`}
                  >
                    {difficultyLabel(q.difficulty)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 text-sm">
                  <span className="text-zinc-500 dark:text-zinc-400">Status</span>
                  <span className="text-zinc-700 dark:text-zinc-300">
                    {q.is_reviewed ? "Reviewed" : "Not reviewed"}
                  </span>
                </div>
                {q.algorithms.length > 0 && (
                  <div className="flex items-start justify-between gap-2 pt-2 text-sm">
                    <span className="flex-shrink-0 text-zinc-500 dark:text-zinc-400">Algorithms</span>
                    <div className="flex flex-wrap justify-end gap-1">
                      {q.algorithms.map((a) => (
                        <span
                          key={a.id}
                          className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
                        >
                          {a.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="hidden overflow-hidden rounded-lg border border-zinc-400 dark:border-zinc-600 md:block">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="bg-zinc-50 dark:bg-zinc-800/60">
                  <th className="w-10 border-b border-zinc-400 px-3 py-1.5 dark:border-zinc-600" />
                  <th className="w-10 border-b border-l border-zinc-400 px-3 py-1.5 dark:border-zinc-600" />
                  <th className="border-b border-l border-zinc-400 px-3 py-1.5 text-left font-semibold text-zinc-700 dark:border-zinc-600 dark:text-zinc-300">
                    Name
                  </th>
                  <th className="border-b border-l border-zinc-400 px-3 py-1.5 text-left font-semibold text-zinc-700 dark:border-zinc-600 dark:text-zinc-300">
                    Difficulty
                  </th>
                  <th className="border-b border-l border-zinc-400 px-3 py-1.5 text-left font-semibold text-zinc-700 dark:border-zinc-600 dark:text-zinc-300">
                    Status
                  </th>
                  <th className="border-b border-l border-zinc-400 px-3 py-1.5 text-left font-semibold text-zinc-700 dark:border-zinc-600 dark:text-zinc-300">
                    Algorithms
                  </th>
                  <th className="w-20 border-b border-l border-zinc-400 px-3 py-1.5 dark:border-zinc-600" />
                </tr>
              </thead>
              <tbody>
                {visibleQuestions.map((q) => (
                  <tr
                    key={q.id}
                    className={
                      q.is_highlighted
                        ? "bg-yellow-100 hover:bg-yellow-200 dark:bg-yellow-900/30 dark:hover:bg-yellow-900/40"
                        : "hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    }
                  >
                    <td className="border-b border-zinc-400 px-3 py-1.5 align-middle dark:border-zinc-600">
                      <input
                        type="checkbox"
                        checked={q.is_reviewed}
                        onChange={() => toggleReviewed(q)}
                        aria-label="Reviewed"
                        className="h-4 w-4 rounded border-gray-300 text-indigo-600 dark:border-gray-600"
                      />
                    </td>
                    <td className="border-b border-l border-zinc-400 px-3 py-1.5 align-middle dark:border-zinc-600">
                      <HighlightStarButton highlighted={q.is_highlighted} onClick={() => toggleHighlighted(q)} />
                    </td>
                    <td className="border-b border-l border-zinc-400 px-3 py-1.5 align-middle dark:border-zinc-600">
                      <a
                        href={q.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {q.name}
                      </a>
                    </td>
                    <td className="border-b border-l border-zinc-400 px-3 py-1.5 align-middle dark:border-zinc-600">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${DIFFICULTY_BADGE_CLASS[q.difficulty]}`}
                      >
                        {difficultyLabel(q.difficulty)}
                      </span>
                    </td>
                    <td className="border-b border-l border-zinc-400 px-3 py-1.5 align-middle text-zinc-600 dark:border-zinc-600 dark:text-zinc-400">
                      {q.is_reviewed ? "Reviewed" : "Not reviewed"}
                    </td>
                    <td className="border-b border-l border-zinc-400 px-3 py-1.5 align-middle dark:border-zinc-600">
                      <div className="flex flex-wrap gap-1">
                        {q.algorithms.map((a) => (
                          <span
                            key={a.id}
                            className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
                          >
                            {a.name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="border-b border-l border-zinc-400 px-3 py-1.5 align-middle dark:border-zinc-600">
                      {rowActionsMenu(q)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <LeetCodeQuestionForm open={isFormOpen} onClose={() => setIsFormOpen(false)} question={editingQuestion} />
    </div>
  );
}
