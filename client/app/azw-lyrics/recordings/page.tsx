"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/hooks/use-auth";
import { AzwLyricsLayout } from "@/components/azw-lyrics/AzwLyricsLayout";
import { AzwLyricsRecordingsContent } from "@/components/azw-lyrics/AzwLyricsRecordingsContent";

export default function AzwLyricsRecordingsPage() {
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
      <AzwLyricsRecordingsContent />
    </AzwLyricsLayout>
  );
}
