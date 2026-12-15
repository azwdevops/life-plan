"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

interface AzwLyricsAddLyricsContextValue {
  isAddLyricsOpen: boolean;
  openAddLyrics: () => void;
  closeAddLyrics: () => void;
}

const AzwLyricsAddLyricsContext = createContext<AzwLyricsAddLyricsContextValue | undefined>(undefined);

export function AzwLyricsAddLyricsProvider({ children }: { children: ReactNode }) {
  const [isAddLyricsOpen, setIsAddLyricsOpen] = useState(false);

  return (
    <AzwLyricsAddLyricsContext.Provider
      value={{
        isAddLyricsOpen,
        openAddLyrics: () => setIsAddLyricsOpen(true),
        closeAddLyrics: () => setIsAddLyricsOpen(false),
      }}
    >
      {children}
    </AzwLyricsAddLyricsContext.Provider>
  );
}

export function useAzwLyricsAddLyrics() {
  const context = useContext(AzwLyricsAddLyricsContext);
  if (!context) {
    throw new Error("useAzwLyricsAddLyrics must be used within an AzwLyricsAddLyricsProvider");
  }
  return context;
}
