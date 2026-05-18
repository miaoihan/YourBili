"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Pause, Play, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function TaskActions({ id, status, isRunning }: { id: string; status: string; isRunning: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function mutate(path: string, init: RequestInit) {
    setError(null);
    const response = await fetch(path, init);
    const payload = (await response.json()) as { ok: boolean; error?: string };
    if (!response.ok || !payload.ok) {
      setError(payload.error || "操作失败");
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex items-center justify-end gap-1">
      {error ? <span className="max-w-44 truncate text-xs text-rose-600">{error}</span> : null}
      <Button
        variant="ghost"
        size="icon"
        title="立即执行"
        disabled={isPending || isRunning}
        onClick={() => startTransition(() => mutate(`/api/tasks/${id}/run`, { method: "POST" }))}
      >
        <RefreshCw className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        title={status === "PAUSED" ? "启用" : "暂停"}
        disabled={isPending}
        onClick={() =>
          startTransition(() =>
            mutate(`/api/tasks/${id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ status: status === "PAUSED" ? "ACTIVE" : "PAUSED" }),
            }),
          )
        }
      >
        {status === "PAUSED" ? <Play className="size-4" /> : <Pause className="size-4" />}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        title="删除"
        disabled={isPending || isRunning}
        onClick={() => startTransition(() => mutate(`/api/tasks/${id}`, { method: "DELETE" }))}
      >
        <Trash2 className="size-4 text-rose-600" />
      </Button>
    </div>
  );
}
