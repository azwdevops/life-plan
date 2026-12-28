"use client";

import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

function toDate(value: string): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function toDateString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function DateField({
  value,
  onChange,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  return (
    <DatePicker
      selected={toDate(value)}
      onChange={(date: Date | null) => {
        if (date) onChange(toDateString(date));
      }}
      dateFormat="dd/MM/yyyy"
      name={ariaLabel}
      title={ariaLabel}
      className="w-32 rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
      popperPlacement="bottom-end"
      popperClassName="react-datepicker-popper-no-backdrop"
    />
  );
}
