"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useAzwLyricsActiveBlog, useAzwLyricsBlogs } from "@/lib/hooks/use-azw-lyrics";
import type { AzwLyricsBlogApi, AzwLyricsLabelApi } from "@/lib/api/azw-lyrics";

const ACTIVE_BLOG_SLUG_STORAGE_KEY = "azwLyricsBlogSlug";

interface AzwLyricsBlogContextValue {
  activeBlogSlug: string | null;
  setActiveBlogSlug: (slug: string) => void;
  activeBlog: AzwLyricsBlogApi | null;
  labels: AzwLyricsLabelApi[];
  blogs: AzwLyricsBlogApi[];
  isLoading: boolean;
}

const AzwLyricsBlogContext = createContext<AzwLyricsBlogContextValue | undefined>(undefined);

export function AzwLyricsBlogProvider({ children }: { children: ReactNode }) {
  const { data: blogs, isLoading: blogsLoading } = useAzwLyricsBlogs();
  const [activeBlogSlug, setActiveBlogSlugState] = useState<string | null>(null);

  useEffect(() => {
    if (!blogs || blogs.length === 0) {
      if (activeBlogSlug !== null) {
        setActiveBlogSlugState(null);
        localStorage.removeItem(ACTIVE_BLOG_SLUG_STORAGE_KEY);
      }
      return;
    }

    const stored = localStorage.getItem(ACTIVE_BLOG_SLUG_STORAGE_KEY);
    if (stored && blogs.some((blog) => blog.slug === stored)) {
      setActiveBlogSlug(stored);
    } else if (activeBlogSlug === null || !blogs.some((blog) => blog.slug === activeBlogSlug)) {
      // Either no active blog yet, or the previously active one no longer
      // exists (e.g. it was just deleted) - fall back to the first blog.
      setActiveBlogSlug(blogs[0].slug);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blogs]);

  const setActiveBlogSlug = (slug: string) => {
    setActiveBlogSlugState(slug);
    localStorage.setItem(ACTIVE_BLOG_SLUG_STORAGE_KEY, slug);
  };

  const { data: activeBlogData, isLoading: activeBlogLoading } = useAzwLyricsActiveBlog(activeBlogSlug);

  return (
    <AzwLyricsBlogContext.Provider
      value={{
        activeBlogSlug,
        setActiveBlogSlug,
        activeBlog: activeBlogData?.blog ?? null,
        labels: activeBlogData?.labels ?? [],
        blogs: blogs ?? [],
        isLoading: blogsLoading || activeBlogLoading,
      }}
    >
      {children}
    </AzwLyricsBlogContext.Provider>
  );
}

export function useAzwLyricsBlog() {
  const context = useContext(AzwLyricsBlogContext);
  if (!context) {
    throw new Error("useAzwLyricsBlog must be used within an AzwLyricsBlogProvider");
  }
  return context;
}
