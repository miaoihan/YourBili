"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BarChart3, MoreHorizontal, Pause, Play, RefreshCw, Settings, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function UpRowActions({ id, status }: { id: string; status: string }) {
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
    <div className="flex items-center justify-end gap-2">
      {error ? <span className="max-w-40 truncate text-xs text-rose-600">{error}</span> : null}
      <Button variant="ghost" size="icon" className="size-8 text-slate-700" title="趋势">
        <BarChart3 className="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 text-slate-700"
        disabled={isPending}
        title="立即同步"
        onClick={() => startTransition(() => mutate(`/api/ups/${id}/sync`, { method: "POST" }))}
      >
        <RefreshCw className="size-4" />
      </Button>
      <Button variant="ghost" size="icon" className="size-8 text-slate-700" title="设置">
        <Settings className="size-4" />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8 text-slate-700" disabled={isPending}>
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onClick={() =>
              startTransition(() =>
                mutate(`/api/ups/${id}`, {
                  method: "PATCH",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ status: status === "PAUSED" ? "MONITORING" : "PAUSED" }),
                }),
              )
            }
          >
            {status === "PAUSED" ? <Play className="size-4" /> : <Pause className="size-4" />}
            {status === "PAUSED" ? "恢复监控" : "暂停监控"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-rose-600 focus:text-rose-600"
            onClick={() => startTransition(() => mutate(`/api/ups/${id}`, { method: "DELETE" }))}
          >
            <Trash2 className="size-4" />
            删除
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
