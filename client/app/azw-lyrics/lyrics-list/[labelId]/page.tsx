"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/hooks/use-auth";
import { AzwLyricsLayout } from "@/components/azw-lyrics/AzwLyricsLayout";
import { AzwLyricsLyricsListContent } from "@/components/azw-lyrics/AzwLyricsLyricsListContent";

export default function AzwLyricsLyricsListPage() {
  const router = useRouter();
  const params = useParams<{ labelId: string }>();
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

  const labelId = Number(params.labelId);

  return (
    <AzwLyricsLayout>
      <AzwLyricsLyricsListContent labelId={labelId} />
    </AzwLyricsLayout>
  );
}
