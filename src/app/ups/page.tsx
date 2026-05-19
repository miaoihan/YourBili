import Image from "next/image";
import Link from "next/link";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { GroupManager } from "@/components/group-manager";
import { UpCreateForm } from "@/components/up-create-form";
import { UpRowActions } from "@/components/up-row-actions";
import { UpStatusFilter } from "@/components/up-status-filter";
import { prisma } from "@/lib/db";
import { listCreatorGroups } from "@/lib/groups";
import { formatDateTime, formatNumber, statusLabel } from "@/lib/view-format";

type PageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export const dynamic = "force-dynamic";

function statusClass(status: string) {
  if (status === "MONITORING") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "ERROR") return "bg-rose-50 text-rose-700 border-rose-200";
  return "border-slate-100 bg-slate-100 text-slate-600";
}

export default async function UpsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = params.q?.trim();
  const group = params.group?.trim();
  const status = params.status?.trim();

  const [creators, groups, totalCount] = await Promise.all([
    prisma.upCreator.findMany({
      where: {
        ...(q
          ? {
              OR: [
                { name: { contains: q } },
                { mid: { contains: q } },
                { description: { contains: q } },
              ],
            }
          : {}),
        ...(group && group !== "ALL" ? { groupName: group } : {}),
        ...(status && status !== "ALL" ? { status } : {}),
      },
      include: { _count: { select: { contents: true } } },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    }),
    listCreatorGroups(),
    prisma.upCreator.count(),
  ]);
  const normalizedGroups = groups.map((item) => ({
    name: item.name,
    value: item.name,
    count: item.count,
  }));
  const activeGroup = group || "ALL";
  const activeGroupExists =
    activeGroup === "ALL" || normalizedGroups.some((item) => item.value === activeGroup);

  function groupHref(value: string) {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (status && status !== "ALL") next.set("status", status);
    if (value !== "ALL") next.set("group", value);
    const query = next.toString();
    return query ? `/ups?${query}` : "/ups";
  }

  return (
    <div className="space-y-8">
      <section>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-normal">UP 主管理</h1>
            <p className="mt-1 text-sm text-slate-500">管理和监控关注的 B 站 UP 主</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <UpCreateForm groups={groups.map((item) => item.name)} />
            <GroupManager groups={groups} />
          </div>
        </div>
      </section>

      <section>
        <form className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative w-[320px] max-w-full shrink-0">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input name="q" defaultValue={q} placeholder="搜索 UP 主名称或 UID" className="rounded-md border-black/[0.06] bg-white pl-8 shadow-none" />
          </div>
          {activeGroup !== "ALL" ? <input type="hidden" name="group" value={activeGroup} /> : null}
          <div className="min-w-[260px] flex-1">
            <div className="flex items-center gap-1 overflow-x-auto">
              <Link
                href={groupHref("ALL")}
                className={[
                  "flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-transparent px-3 text-sm transition",
                  activeGroup === "ALL"
                    ? "border-black/[0.055] bg-muted/70 text-slate-950"
                    : "text-slate-600 hover:bg-muted/70 hover:text-slate-950",
                ].join(" ")}
              >
                全部
                <span className="text-xs text-slate-400">{totalCount}</span>
              </Link>
              {normalizedGroups.map((item) => (
                <Link
                  key={item.value}
                  href={groupHref(item.value)}
                  className={[
                    "flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-transparent px-3 text-sm transition",
                    activeGroup === item.value
                      ? "border-black/[0.055] bg-muted/70 text-slate-950"
                      : "text-slate-600 hover:bg-muted/70 hover:text-slate-950",
                  ].join(" ")}
                  title={`${item.name} (${item.count})`}
                >
                  <span className="max-w-28 truncate">{item.name}</span>
                  <span className="text-xs text-slate-400">{item.count}</span>
                </Link>
              ))}
              {!activeGroupExists ? (
                <Link
                  href={groupHref(activeGroup)}
                  className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-black/[0.055] bg-muted/70 px-3 text-sm text-slate-950"
                  title={activeGroup}
                >
                  <span className="max-w-28 truncate">{activeGroup}</span>
                  <span className="text-xs text-slate-400">0</span>
                </Link>
              ) : null}
            </div>
          </div>
          <div className="ml-auto flex shrink-0">
            <UpStatusFilter q={q} group={activeGroup} status={status} />
          </div>
        </form>

        <div className="overflow-x-auto">
        <Table className="min-w-[960px]">
          <TableHeader>
            <TableRow className="border-b border-black/[0.045] hover:bg-transparent">
              <TableHead className="h-12 text-slate-700">UP 主</TableHead>
              <TableHead>分组</TableHead>
              <TableHead>粉丝数</TableHead>
              <TableHead>内容数</TableHead>
              <TableHead>最近更新</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {creators.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-slate-500">
                  暂无 UP 主。添加 UID 后会先抓取公开名片信息。
                </TableCell>
              </TableRow>
            ) : (
              creators.map((creator) => (
                <TableRow key={creator.id} className="h-[72px] border-b border-slate-100 hover:bg-slate-50/70">
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {creator.avatarUrl ? (
                        <Image
                          src={creator.avatarUrl}
                          alt=""
                          width={44}
                          height={44}
                          className="size-11 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex size-11 items-center justify-center rounded-full bg-slate-100 text-sm font-medium">
                          {creator.name.slice(0, 1)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="truncate font-medium">{creator.name}</div>
                        <div className="text-xs text-slate-500">UID: {creator.mid}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="bg-sky-50 text-sky-700">
                      {creator.groupName}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatNumber(creator.followerCount)}</TableCell>
                  <TableCell>{creator._count.contents}</TableCell>
                  <TableCell>{formatDateTime(creator.lastFetchedAt)}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className={statusClass(creator.status)}>
                      {statusLabel(creator.status)}
                    </Badge>
                    {creator.lastError ? (
                      <div className="mt-1 max-w-56 truncate text-xs text-rose-600">{creator.lastError}</div>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right">
                    <UpRowActions
                      id={creator.id}
                      status={creator.status}
                      name={creator.name}
                      groupName={creator.groupName}
                      groups={groups.map((item) => item.name)}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        </div>
      </section>
    </div>
  );
}
