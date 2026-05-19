"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FolderPlus, GripVertical, Pencil, Trash2 } from "lucide-react";
import { DEFAULT_GROUP_NAME } from "@/lib/constants";
import type { CreatorGroupSummary } from "@/lib/groups";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type GroupAction = {
  type: "rename" | "delete";
  name: string;
};

type ApiPayload = {
  ok: boolean;
  error?: string;
};

export function GroupManager({ groups }: { groups: CreatorGroupSummary[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<GroupAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [optimisticOrder, setOptimisticOrder] = useState<string[] | null>(null);
  const [draggingName, setDraggingName] = useState<string | null>(null);
  const [dragOverName, setDragOverName] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const groupMap = new Map(groups.map((group) => [group.name, group]));
  const orderedGroups =
    optimisticOrder?.length === groups.length && optimisticOrder.every((name) => groupMap.has(name))
      ? optimisticOrder.map((name) => groupMap.get(name)!)
      : groups;
  const moveTargets = orderedGroups.filter((group) => group.name !== action?.name);

  async function request(init: RequestInit) {
    setError(null);
    const response = await fetch("/api/groups", {
      ...init,
      headers: { "content-type": "application/json", ...init.headers },
    });
    const payload = (await response.json()) as ApiPayload;
    if (!response.ok || !payload.ok) {
      setError(payload.error || "操作失败");
      return false;
    }
    router.refresh();
    return true;
  }

  function onCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const ok = await request({
        method: "POST",
        body: JSON.stringify({ name: formData.get("name") }),
      });
      if (ok) form.reset();
    });
  }

  function onRename(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action) return;
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const ok = await request({
        method: "PATCH",
        body: JSON.stringify({ name: action.name, nextName: formData.get("nextName") }),
      });
      if (ok) setAction(null);
    });
  }

  function onDelete(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action) return;
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const ok = await request({
        method: "DELETE",
        body: JSON.stringify({ name: action.name, moveTo: formData.get("moveTo") }),
      });
      if (ok) setAction(null);
    });
  }

  function persistOrder(nextGroups: CreatorGroupSummary[]) {
    const nextOrder = nextGroups.map((group) => group.name);
    setOptimisticOrder(nextOrder);

    startTransition(async () => {
      const ok = await request({
        method: "PATCH",
        body: JSON.stringify({ names: nextOrder }),
      });
      if (!ok) setOptimisticOrder(null);
    });
  }

  function onDropGroup(targetName: string) {
    if (!draggingName || draggingName === targetName) return;
    if (targetName === DEFAULT_GROUP_NAME || draggingName === DEFAULT_GROUP_NAME) return;
    const fromIndex = orderedGroups.findIndex((group) => group.name === draggingName);
    const toIndex = orderedGroups.findIndex((group) => group.name === targetName);
    if (fromIndex < 0 || toIndex < 0) return;

    const nextGroups = [...orderedGroups];
    const [moved] = nextGroups.splice(fromIndex, 1);
    nextGroups.splice(toIndex, 0, moved);
    persistOrder(nextGroups);
    setDraggingName(null);
    setDragOverName(null);
  }

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" className="h-9 rounded-md border-black/[0.08] bg-white shadow-none">
            <FolderPlus className="size-4" />
            分组管理
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>分组管理</DialogTitle>
            <DialogDescription>新建分组，或调整已有分组名称和迁移规则。</DialogDescription>
          </DialogHeader>

          <form className="grid gap-3 rounded-lg border border-black/[0.055] bg-slate-50 p-3 sm:grid-cols-[1fr_auto]" onSubmit={onCreate}>
            <div className="space-y-2">
              <Label htmlFor="group-name">分组名称</Label>
              <Input id="group-name" name="name" maxLength={32} required />
            </div>
            <Button type="submit" disabled={isPending} className="self-end bg-[var(--app-primary)] hover:bg-[var(--app-primary-hover)]">
              {isPending ? "创建中..." : "创建"}
            </Button>
          </form>

          {error ? <div className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}

          <div className="max-h-[420px] overflow-auto rounded-lg border border-black/[0.055] bg-white">
            <div className="grid grid-cols-[28px_1fr_72px_96px] border-b border-black/[0.045] bg-slate-50 px-4 py-3 text-sm font-medium text-slate-600 sm:grid-cols-[32px_1fr_100px_120px]">
              <div />
              <div>分组名称</div>
              <div>UP 数量</div>
              <div className="text-right">操作</div>
            </div>
            {orderedGroups.map((group) => {
              const isDefault = group.name === DEFAULT_GROUP_NAME;
              const isDragging = draggingName === group.name;
              return (
                <div
                  key={group.name}
                  className={[
                    "grid min-h-14 grid-cols-[28px_1fr_72px_96px] items-center border-b border-slate-100 px-4 py-2 last:border-b-0 sm:grid-cols-[32px_1fr_100px_120px]",
                    isDragging ? "bg-[var(--app-primary-soft)] opacity-70" : "bg-white",
                    dragOverName === group.name && !isDragging ? "ring-2 ring-inset ring-[var(--app-primary-ring)]" : "",
                  ].join(" ")}
                  onDragOver={(event) => {
                    if (isDefault) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setDragOverName(group.name);
                  }}
                  onDrop={() => onDropGroup(group.name)}
                  onDragLeave={() => setDragOverName((current) => (current === group.name ? null : current))}
                >
                  <div
                    draggable={!isDefault}
                    className={
                      isDefault
                        ? "text-slate-300"
                        : "cursor-grab text-slate-400 opacity-0 transition-opacity group-hover/row:opacity-100 active:cursor-grabbing"
                    }
                    title={isDefault ? "默认分组固定在最前" : "拖拽排序"}
                    onDragStart={(event) => {
                      if (isDefault) {
                        event.preventDefault();
                        return;
                      }
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", group.name);
                      setDraggingName(group.name);
                    }}
                    onDragEnd={() => {
                      setDraggingName(null);
                      setDragOverName(null);
                    }}
                  >
                    {isDefault ? null : <GripVertical className="size-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-medium">{group.name}</div>
                    {isDefault ? <div className="mt-1 text-xs text-slate-500">默认兜底分组</div> : null}
                  </div>
                  <div className="text-sm text-slate-600">{group.count}</div>
                  <div className="flex justify-end gap-1">
                    {isDefault ? null : (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="重命名"
                          disabled={isPending}
                          onClick={() => {
                            setError(null);
                            setAction({ type: "rename", name: group.name });
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="删除"
                          className="text-rose-600 hover:text-rose-700"
                          disabled={isPending}
                          onClick={() => {
                            setError(null);
                            setAction({ type: "delete", name: group.name });
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={action?.type === "rename"} onOpenChange={(nextOpen) => !nextOpen && setAction(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>重命名分组</DialogTitle>
            <DialogDescription>会同步更新该分组下的 UP 主和按组监控任务。</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={onRename}>
            <div className="space-y-2">
              <Label htmlFor="next-name">新名称</Label>
              <Input id="next-name" name="nextName" maxLength={32} defaultValue={action?.name} required />
            </div>
            {error ? <div className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}
            <Button type="submit" disabled={isPending} className="w-full bg-[var(--app-primary)] hover:bg-[var(--app-primary-hover)]">
              {isPending ? "保存中..." : "保存"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={action?.type === "delete"} onOpenChange={(nextOpen) => !nextOpen && setAction(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>删除分组</DialogTitle>
            <DialogDescription>删除前会把该分组内的 UP 主和按组任务迁移到指定分组。</DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={onDelete}>
            <div className="space-y-2">
              <Label htmlFor="move-to">迁移到</Label>
              <select
                id="move-to"
                name="moveTo"
                defaultValue={DEFAULT_GROUP_NAME}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-none outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {moveTargets.map((group) => (
                  <option key={group.name} value={group.name}>
                    {group.name}
                  </option>
                ))}
              </select>
            </div>
            {error ? <div className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div> : null}
            <Button type="submit" disabled={isPending} variant="destructive" className="w-full">
              {isPending ? "删除中..." : "删除并迁移"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
