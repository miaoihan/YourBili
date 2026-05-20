"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BarChart3, MoreHorizontal, Pause, Play, RefreshCw, Settings, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GroupComboboxInput } from "@/components/group-combobox-input";
import { RiskControlCookieDialog } from "@/components/risk-control-cookie-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isRiskControlMessage } from "@/lib/risk-control";

export function UpRowActions({
  id,
  status,
  name,
  groupName,
  groups,
}: {
  id: string;
  status: string;
  name: string;
  groupName: string;
  groups: string[];
}) {
  const router = useRouter();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [riskDialogOpen, setRiskDialogOpen] = useState(false);
  const [riskMessage, setRiskMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  async function mutate(path: string, init: RequestInit) {
    setError(null);
    const response = await fetch(path, init);
    const payload = (await response.json()) as { ok: boolean; error?: string };
    if (!response.ok || !payload.ok) {
      const message = payload.error || "操作失败";
      if (isRiskControlMessage(message)) {
        setRiskMessage(message);
        setRiskDialogOpen(true);
      } else {
        setError(message);
      }
      return false;
    }
    router.refresh();
    return true;
  }

  function onSettingsSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const ok = await mutate(`/api/ups/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          groupName: formData.get("groupName") || "未分组",
        }),
      });
      if (ok) setSettingsOpen(false);
    });
  }

  return (
    <div className="flex items-center justify-center gap-px">
      {error ? <span className="max-w-40 truncate text-xs text-rose-600">{error}</span> : null}
      <Button asChild variant="ghost" size="icon" className="size-6 text-slate-700" title="趋势">
        <Link href={`/ups/${id}/trends`} aria-label={`${name} 趋势`}>
          <BarChart3 className="size-3.5" />
        </Link>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-6 text-slate-700"
        disabled={isPending}
        title="立即同步"
        onClick={() =>
          startTransition(() => {
            void mutate(`/api/ups/${id}/sync`, { method: "POST" });
          })
        }
      >
        <RefreshCw className="size-3.5" />
      </Button>
      <Button variant="ghost" size="icon" className="size-6 text-slate-700" title="设置" onClick={() => setSettingsOpen(true)}>
        <Settings className="size-3.5" />
      </Button>
      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>UP 主设置</DialogTitle>
            <DialogDescription>修改展示名称和所属分组。</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={onSettingsSubmit}>
            <div className="space-y-2">
              <Label htmlFor={`name-${id}`}>名称</Label>
              <Input id={`name-${id}`} name="name" defaultValue={name} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`group-${id}`}>分组</Label>
              <GroupComboboxInput id={`group-${id}`} name="groupName" defaultValue={groupName} groups={groups} />
            </div>
            <Button type="submit" disabled={isPending} className="w-full bg-[var(--app-primary)] hover:bg-[var(--app-primary-hover)]">
              {isPending ? "保存中..." : "保存设置"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      <RiskControlCookieDialog open={riskDialogOpen} onOpenChange={setRiskDialogOpen} message={riskMessage} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-6 text-slate-700" disabled={isPending}>
            <MoreHorizontal className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onClick={() =>
              startTransition(() => {
                void mutate(`/api/ups/${id}`, {
                  method: "PATCH",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ status: status === "PAUSED" ? "MONITORING" : "PAUSED" }),
                });
              })
            }
          >
            {status === "PAUSED" ? <Play className="size-4" /> : <Pause className="size-4" />}
            {status === "PAUSED" ? "恢复监控" : "暂停监控"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-rose-600 focus:text-rose-600"
            onClick={() =>
              startTransition(() => {
                void mutate(`/api/ups/${id}`, { method: "DELETE" });
              })
            }
          >
            <Trash2 className="size-4" />
            删除
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
