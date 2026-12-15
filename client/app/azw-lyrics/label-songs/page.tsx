"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/hooks/use-auth";
import { AzwLyricsLayout } from "@/components/azw-lyrics/AzwLyricsLayout";
import { AzwLyricsLabelSongsContent } from "@/components/azw-lyrics/AzwLyricsLabelSongsContent";

export default function AzwLyricsLabelSongsPage() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  useEffect(() => {
    if (!hasMounted || isLoading) return;
    if (!isAuthenticated) {
      router.push("/login");
    }
  }, [hasMounted, isAuthenticated, isLoading, router]);

  if (!hasMounted || isLoading || !isAuthenticated) {
    return (
      <AzwLyricsLayout>
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-gray-500 dark:text-gray-400">
          Loading…
        </div>
      </AzwLyricsLayout>
    );
  }

  return (
    <AzwLyricsLayout>
      <AzwLyricsLabelSongsContent />
    </AzwLyricsLayout>
  );
}
