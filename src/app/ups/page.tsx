import Image from "next/image";
import Link from "next/link";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ColumnResizeHandle } from "@/components/column-resize-handle";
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
import { SortHeader } from "@/components/sort-header";
import { UpCreateForm } from "@/components/up-create-form";
import { UpRowActions } from "@/components/up-row-actions";
import { UpStatusFilter } from "@/components/up-status-filter";
import { prisma } from "@/lib/db";
import { listCreatorGroups } from "@/lib/groups";
import {
  compareNullableDate,
  compareNullableNumber,
  compareNumber,
  compareString,
  parseSortOrder,
  type SortOrder,
} from "@/lib/table-sort";
import { cn } from "@/lib/utils";
import { formatDateTime, formatNumber, formatSignedNumber, statusLabel } from "@/lib/view-format";

type PageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export const dynamic = "force-dynamic";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const columnWidths = {
  name: "var(--ups-name-col-width, 220px)",
  followers: "var(--ups-followers-col-width, 100px)",
  followerTrend: "var(--ups-follower-trend-col-width, 124px)",
  likes: "var(--ups-likes-col-width, 100px)",
  likeTrend: "var(--ups-like-trend-col-width, 112px)",
  videos: "var(--ups-videos-col-width, 110px)",
  posts: "var(--ups-posts-col-width, 110px)",
  updated: "var(--ups-updated-col-width, 118px)",
  status: "var(--ups-status-col-width, 118px)",
  actions: "var(--ups-actions-col-width, 112px)",
} as const;
const nameColumnStyle = {
  width: columnWidths.name,
  minWidth: columnWidths.name,
  maxWidth: columnWidths.name,
};
const actionsColumnStyle = {
  width: columnWidths.actions,
  minWidth: columnWidths.actions,
  maxWidth: columnWidths.actions,
};

type CreatorSnapshot = {
  creatorId: string | null;
  capturedAt: Date;
  followerCount: number | null;
  likeCount: number | null;
};

type UpSortKey =
  | "name"
  | "groupName"
  | "followerCount"
  | "followers24h"
  | "likeCount"
  | "likes24h"
  | "videoCount"
  | "posts24h"
  | "lastFetchedAt"
  | "status";

const UP_SORT_KEYS = new Set<UpSortKey>([
  "name",
  "groupName",
  "followerCount",
  "followers24h",
  "likeCount",
  "likes24h",
  "videoCount",
  "posts24h",
  "lastFetchedAt",
  "status",
]);

function parseUpSort(value: string | undefined) {
  return value && UP_SORT_KEYS.has(value as UpSortKey) ? (value as UpSortKey) : null;
}

function defaultUpSortOrder(sort: UpSortKey | null): SortOrder {
  return sort === "name" || sort === "groupName" || sort === "status" ? "asc" : "desc";
}

function statusClass(status: string) {
  if (status === "MONITORING") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "ERROR") return "bg-rose-50 text-rose-700 border-rose-200";
  return "border-slate-100 bg-slate-100 text-slate-600";
}

function latestSnapshotAtOrBefore(
  snapshots: CreatorSnapshot[],
  creatorId: string,
  cutoff: Date,
) {
  return snapshots.find(
    (snapshot) =>
      snapshot.creatorId === creatorId && snapshot.capturedAt.getTime() <= cutoff.getTime(),
  );
}

function delta(current: number, baseline: number | null | undefined) {
  if (baseline === null || baseline === undefined) return null;
  return current - baseline;
}

function trendClass(value: number | null) {
  if (value === null) return "text-slate-400";
  if (value > 0) return "text-rose-600";
  if (value < 0) return "text-emerald-600";
  return "text-slate-500";
}

function TrendLine({
  label,
  value,
  missingLabel = "历史快照不足",
}: {
  label: string;
  value: number | null;
  missingLabel?: string;
}) {
  return (
    <div className="flex items-center gap-1.5 text-xs" title={value === null ? missingLabel : undefined}>
      <span className="w-10 text-slate-400">{label}</span>
      <span className={cn("font-medium tabular-nums", trendClass(value))}>
        {formatSignedNumber(value)}
      </span>
    </div>
  );
}

function CountLine({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-1.5 text-xs" title="按本地内容库发布时间统计">
      <span className="w-10 text-slate-400">{label}</span>
      <span className="font-medium tabular-nums text-slate-600">{formatSignedNumber(value)}</span>
    </div>
  );
}

export default async function UpsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = params.q?.trim();
  const group = params.group?.trim();
  const status = params.status?.trim();
  const sort = parseUpSort(params.sort?.trim());
  const order = parseSortOrder(params.order?.trim(), defaultUpSortOrder(sort));
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - HOUR_MS);
  const oneDayAgo = new Date(now.getTime() - DAY_MS);
  const sevenDaysAgo = new Date(now.getTime() - 7 * DAY_MS);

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
  const creatorIds = creators.map((creator) => creator.id);
  const [snapshots, recentPosts24h, recentPosts7d] = creatorIds.length
    ? await Promise.all([
        prisma.metricSnapshot.findMany({
          where: {
            creatorId: { in: creatorIds },
            capturedAt: { gte: new Date(now.getTime() - 8 * DAY_MS) },
          },
          select: {
            creatorId: true,
            capturedAt: true,
            followerCount: true,
            likeCount: true,
          },
          orderBy: { capturedAt: "desc" },
        }),
        prisma.contentItem.groupBy({
          by: ["creatorId"],
          where: {
            creatorId: { in: creatorIds },
            publishedAt: { gte: oneDayAgo },
          },
          _count: { _all: true },
        }),
        prisma.contentItem.groupBy({
          by: ["creatorId"],
          where: {
            creatorId: { in: creatorIds },
            publishedAt: { gte: sevenDaysAgo },
          },
          _count: { _all: true },
        }),
      ])
    : [[], [], []];
  const posts24hByCreatorId = new Map(
    recentPosts24h.map((item) => [item.creatorId, item._count._all]),
  );
  const posts7dByCreatorId = new Map(
    recentPosts7d.map((item) => [item.creatorId, item._count._all]),
  );
  const trendsByCreatorId = new Map(
    creators.map((creator) => {
      const h1 = latestSnapshotAtOrBefore(snapshots, creator.id, oneHourAgo);
      const d1 = latestSnapshotAtOrBefore(snapshots, creator.id, oneDayAgo);
      const d7 = latestSnapshotAtOrBefore(snapshots, creator.id, sevenDaysAgo);

      return [
        creator.id,
        {
          followers1h: delta(creator.followerCount, h1?.followerCount),
          followers24h: delta(creator.followerCount, d1?.followerCount),
          followers7d: delta(creator.followerCount, d7?.followerCount),
          likes24h: delta(creator.likeCount, d1?.likeCount),
          likes7d: delta(creator.likeCount, d7?.likeCount),
          posts24h: posts24hByCreatorId.get(creator.id) ?? 0,
          posts7d: posts7dByCreatorId.get(creator.id) ?? 0,
        },
      ] as const;
    }),
  );
  const sortedCreators = sort
    ? [...creators].sort((a, b) => {
        const trendA = trendsByCreatorId.get(a.id);
        const trendB = trendsByCreatorId.get(b.id);
        let result = 0;

        if (sort === "name") result = compareString(a.name, b.name, order);
        if (sort === "groupName") result = compareString(a.groupName, b.groupName, order);
        if (sort === "followerCount") result = compareNumber(a.followerCount, b.followerCount, order);
        if (sort === "followers24h") {
          result = compareNullableNumber(trendA?.followers24h, trendB?.followers24h, order);
        }
        if (sort === "likeCount") result = compareNumber(a.likeCount, b.likeCount, order);
        if (sort === "likes24h") result = compareNullableNumber(trendA?.likes24h, trendB?.likes24h, order);
        if (sort === "videoCount") result = compareNumber(a.videoCount, b.videoCount, order);
        if (sort === "posts24h") result = compareNumber(trendA?.posts24h ?? 0, trendB?.posts24h ?? 0, order);
        if (sort === "lastFetchedAt") result = compareNullableDate(a.lastFetchedAt, b.lastFetchedAt, order);
        if (sort === "status") result = compareString(statusLabel(a.status), statusLabel(b.status), order);

        return result || compareString(a.name, b.name, "asc");
      })
    : creators;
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
    if (sort) {
      next.set("sort", sort);
      next.set("order", order);
    }
    if (value !== "ALL") next.set("group", value);
    const query = next.toString();
    return query ? `/ups?${query}` : "/ups";
  }

  function sortHref(key: UpSortKey, defaultOrder: SortOrder = "desc") {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (activeGroup !== "ALL") next.set("group", activeGroup);
    if (status && status !== "ALL") next.set("status", status);
    next.set("sort", key);
    next.set("order", sort === key ? (order === "asc" ? "desc" : "asc") : defaultOrder);
    const query = next.toString();
    return `/ups?${query}`;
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

      <section className="rounded-lg border border-black/[0.055] bg-white shadow-none">
        <form className="flex flex-wrap items-center gap-3 border-b border-black/[0.045] p-4">
          <div className="relative w-[320px] max-w-full shrink-0">
            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input name="q" defaultValue={q} placeholder="搜索 UP 主名称或 UID" className="rounded-md border-black/[0.06] bg-white pl-8 shadow-none" />
          </div>
          {activeGroup !== "ALL" ? <input type="hidden" name="group" value={activeGroup} /> : null}
          {sort ? <input type="hidden" name="sort" value={sort} /> : null}
          {sort ? <input type="hidden" name="order" value={order} /> : null}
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
            <UpStatusFilter q={q} group={activeGroup} status={status} sort={sort ?? undefined} order={sort ? order : undefined} />
          </div>
        </form>

        <Table className="min-w-[1240px]">
          <colgroup>
            <col style={{ width: columnWidths.name }} />
            <col style={{ width: columnWidths.followers }} />
            <col style={{ width: columnWidths.followerTrend }} />
            <col style={{ width: columnWidths.likes }} />
            <col style={{ width: columnWidths.likeTrend }} />
            <col style={{ width: columnWidths.videos }} />
            <col style={{ width: columnWidths.posts }} />
            <col style={{ width: columnWidths.updated }} />
            <col style={{ width: columnWidths.status }} />
            <col style={{ width: columnWidths.actions }} />
          </colgroup>
          <TableHeader>
            <TableRow>
              <TableHead
                className="sticky left-0 z-20 bg-muted/70 shadow-[1px_0_0_rgba(15,23,42,0.06)]"
                style={nameColumnStyle}
              >
                <SortHeader href={sortHref("name", "asc")} active={sort === "name"} order={order}>
                  UP 主
                </SortHeader>
                <ColumnResizeHandle cssVar="--ups-name-col-width" defaultWidth={220} minWidth={180} maxWidth={360} />
              </TableHead>
              <TableHead className="relative">
                <SortHeader href={sortHref("followerCount")} active={sort === "followerCount"} order={order}>
                  粉丝数
                </SortHeader>
                <ColumnResizeHandle cssVar="--ups-followers-col-width" defaultWidth={100} minWidth={80} maxWidth={180} />
              </TableHead>
              <TableHead className="relative">
                <SortHeader
                  href={sortHref("followers24h")}
                  active={sort === "followers24h"}
                  order={order}
                  title="按 24h 涨粉排序"
                >
                  涨粉趋势
                </SortHeader>
                <ColumnResizeHandle cssVar="--ups-follower-trend-col-width" defaultWidth={124} minWidth={100} maxWidth={220} />
              </TableHead>
              <TableHead className="relative">
                <SortHeader href={sortHref("likeCount")} active={sort === "likeCount"} order={order}>
                  获赞数
                </SortHeader>
                <ColumnResizeHandle cssVar="--ups-likes-col-width" defaultWidth={100} minWidth={80} maxWidth={180} />
              </TableHead>
              <TableHead className="relative">
                <SortHeader
                  href={sortHref("likes24h")}
                  active={sort === "likes24h"}
                  order={order}
                  title="按 24h 获赞增长排序"
                >
                  获赞趋势
                </SortHeader>
                <ColumnResizeHandle cssVar="--ups-like-trend-col-width" defaultWidth={112} minWidth={100} maxWidth={220} />
              </TableHead>
              <TableHead className="relative">
                <SortHeader href={sortHref("videoCount")} active={sort === "videoCount"} order={order}>
                  投稿/入库
                </SortHeader>
                <ColumnResizeHandle cssVar="--ups-videos-col-width" defaultWidth={110} minWidth={90} maxWidth={190} />
              </TableHead>
              <TableHead className="relative">
                <SortHeader
                  href={sortHref("posts24h")}
                  active={sort === "posts24h"}
                  order={order}
                  title="按 24h 新增投稿排序"
                >
                  新增投稿
                </SortHeader>
                <ColumnResizeHandle cssVar="--ups-posts-col-width" defaultWidth={110} minWidth={90} maxWidth={190} />
              </TableHead>
              <TableHead className="relative">
                <SortHeader href={sortHref("lastFetchedAt")} active={sort === "lastFetchedAt"} order={order}>
                  最近更新
                </SortHeader>
                <ColumnResizeHandle cssVar="--ups-updated-col-width" defaultWidth={118} minWidth={100} maxWidth={220} />
              </TableHead>
              <TableHead className="relative">
                <SortHeader href={sortHref("status", "asc")} active={sort === "status"} order={order}>
                  状态
                </SortHeader>
                <ColumnResizeHandle cssVar="--ups-status-col-width" defaultWidth={118} minWidth={92} maxWidth={200} />
              </TableHead>
              <TableHead
                className="sticky right-0 z-20 bg-muted/70 px-1 text-center shadow-[-1px_0_0_rgba(15,23,42,0.06)]"
                style={actionsColumnStyle}
              >
                操作
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedCreators.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="h-32 text-center text-slate-500">
                  暂无 UP 主。添加 UID 后会先抓取公开名片信息。
                </TableCell>
              </TableRow>
            ) : (
              sortedCreators.map((creator) => {
                const trend = trendsByCreatorId.get(creator.id);

                return (
                  <TableRow key={creator.id}>
                    <TableCell
                      className="sticky left-0 z-10 bg-white shadow-[1px_0_0_rgba(15,23,42,0.06)] group-hover/row:bg-slate-50"
                      style={nameColumnStyle}
                    >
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
                          <div className="mt-1">
                            <Badge variant="outline" className="bg-sky-50 text-sky-700">
                              {creator.groupName}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{formatNumber(creator.followerCount)}</TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <TrendLine label="1h" value={trend?.followers1h ?? null} />
                        <TrendLine label="24h" value={trend?.followers24h ?? null} />
                        <TrendLine label="7d" value={trend?.followers7d ?? null} />
                      </div>
                    </TableCell>
                    <TableCell>{formatNumber(creator.likeCount)}</TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <TrendLine label="24h" value={trend?.likes24h ?? null} />
                        <TrendLine label="7d" value={trend?.likes7d ?? null} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{formatNumber(creator.videoCount)}</div>
                      <div className="mt-1 text-xs text-slate-500">入库 {creator._count.contents}</div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <CountLine label="24h" value={trend?.posts24h ?? 0} />
                        <CountLine label="7d" value={trend?.posts7d ?? 0} />
                      </div>
                    </TableCell>
                    <TableCell>{formatDateTime(creator.lastFetchedAt)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={statusClass(creator.status)}>
                        {statusLabel(creator.status)}
                      </Badge>
                      {creator.lastError ? (
                        <div className="mt-1 max-w-56 truncate text-xs text-rose-600">{creator.lastError}</div>
                      ) : null}
                    </TableCell>
                    <TableCell
                      className="sticky right-0 z-10 bg-white px-1 text-center shadow-[-1px_0_0_rgba(15,23,42,0.06)] group-hover/row:bg-slate-50"
                      style={actionsColumnStyle}
                    >
                      <UpRowActions
                        id={creator.id}
                        status={creator.status}
                        name={creator.name}
                        groupName={creator.groupName}
                        groups={groups.map((item) => item.name)}
                      />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
