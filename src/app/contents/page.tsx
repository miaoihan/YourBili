import type { ReactNode } from "react";
import Image from "next/image";
import { Search, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SortHeader } from "@/components/sort-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { biliVideoUrl } from "@/lib/bilibili/utils";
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
import { formatDate, formatDateTime, formatNumber, formatSignedNumber } from "@/lib/view-format";

type PageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export const dynamic = "force-dynamic";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

type ContentSnapshot = {
  contentId: string | null;
  capturedAt: Date;
  viewCount: number | null;
  danmakuCount: number | null;
  replyCount: number | null;
  favoriteCount: number | null;
  coinCount: number | null;
  shareCount: number | null;
  likeCount: number | null;
};

type ContentSortKey =
  | "title"
  | "creatorName"
  | "groupName"
  | "viewCount"
  | "viewsTrend"
  | "interactionTotal"
  | "interactionsTrend"
  | "favoriteCount"
  | "publishedAt"
  | "lastFetchedAt";

const CONTENT_SORT_KEYS = new Set<ContentSortKey>([
  "title",
  "creatorName",
  "groupName",
  "viewCount",
  "viewsTrend",
  "interactionTotal",
  "interactionsTrend",
  "favoriteCount",
  "publishedAt",
  "lastFetchedAt",
]);

type TrendWindow = "1h" | "24h" | "7d";

const TREND_WINDOWS = new Set<TrendWindow>(["1h", "24h", "7d"]);

function parseContentSort(value: string | undefined) {
  if (value === "views24h") return "viewsTrend";
  if (value === "interactions24h") return "interactionsTrend";
  return value && CONTENT_SORT_KEYS.has(value as ContentSortKey) ? (value as ContentSortKey) : null;
}

function parseTrendWindow(value: string | undefined): TrendWindow {
  return value && TREND_WINDOWS.has(value as TrendWindow) ? (value as TrendWindow) : "1h";
}

function defaultContentSortOrder(sort: ContentSortKey | null): SortOrder {
  return sort === "title" || sort === "creatorName" || sort === "groupName" ? "asc" : "desc";
}

function latestSnapshotNearBaseline(
  snapshots: ContentSnapshot[],
  contentId: string,
  cutoff: Date,
  toleranceMs: number,
) {
  const earliest = cutoff.getTime() - toleranceMs;
  return snapshots.find(
    (snapshot) =>
      snapshot.contentId === contentId &&
      snapshot.capturedAt.getTime() <= cutoff.getTime() &&
      snapshot.capturedAt.getTime() >= earliest,
  );
}

function delta(current: number, baseline: number | null | undefined) {
  if (baseline === null || baseline === undefined) return null;
  return current - baseline;
}

function interactionTotal(input: {
  danmakuCount: number | null;
  replyCount: number | null;
  favoriteCount: number | null;
  coinCount: number | null;
  shareCount: number | null;
  likeCount: number | null;
}) {
  return (
    (input.danmakuCount ?? 0) +
    (input.replyCount ?? 0) +
    (input.favoriteCount ?? 0) +
    (input.coinCount ?? 0) +
    (input.shareCount ?? 0) +
    (input.likeCount ?? 0)
  );
}

function trendSortValue(
  trend:
    | {
        views1h: number | null;
        views24h: number | null;
        views7d: number | null;
        interactions1h: number | null;
        interactions24h: number | null;
        interactions7d: number | null;
      }
    | undefined,
  metric: "views" | "interactions",
  window: TrendWindow,
) {
  if (!trend) return null;
  if (metric === "views") {
    if (window === "1h") return trend.views1h;
    if (window === "24h") return trend.views24h;
    return trend.views7d;
  }

  if (window === "1h") return trend.interactions1h;
  if (window === "24h") return trend.interactions24h;
  return trend.interactions7d;
}

function trendClass(value: number | null) {
  if (value === null) return "text-slate-400";
  if (value > 0) return "text-rose-600";
  if (value < 0) return "text-emerald-600";
  return "text-slate-500";
}

function NumberValue({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("font-semibold tabular-nums text-slate-950", className)}>
      {children}
    </span>
  );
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
      <span className={cn("font-semibold tabular-nums", trendClass(value))}>
        {formatSignedNumber(value)}
      </span>
    </div>
  );
}

export default async function ContentsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = params.q?.trim();
  const group = params.group?.trim();
  const creatorId = params.creatorId?.trim();
  const from = params.from?.trim();
  const to = params.to?.trim();
  const sort = parseContentSort(params.sort?.trim());
  const order = parseSortOrder(params.order?.trim(), defaultContentSortOrder(sort));
  const trendWindow = parseTrendWindow(params.trendWindow?.trim());
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - HOUR_MS);
  const oneDayAgo = new Date(now.getTime() - DAY_MS);
  const sevenDaysAgo = new Date(now.getTime() - 7 * DAY_MS);

  const [contents, creators, groups] = await Promise.all([
    prisma.contentItem.findMany({
      where: {
        ...(q ? { title: { contains: q } } : {}),
        ...(creatorId && creatorId !== "ALL" ? { creatorId } : {}),
        ...(group && group !== "ALL" ? { creator: { groupName: group } } : {}),
        ...(from || to
          ? {
              publishedAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
      },
      include: { creator: true },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 200,
    }),
    prisma.upCreator.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    listCreatorGroups(),
  ]);
  const contentIds = contents.map((item) => item.id);
  const snapshots = contentIds.length
    ? await prisma.metricSnapshot.findMany({
        where: {
          contentId: { in: contentIds },
          capturedAt: { gte: new Date(now.getTime() - 8 * DAY_MS) },
        },
        select: {
          contentId: true,
          capturedAt: true,
          viewCount: true,
          danmakuCount: true,
          replyCount: true,
          favoriteCount: true,
          coinCount: true,
          shareCount: true,
          likeCount: true,
        },
        orderBy: { capturedAt: "desc" },
      })
    : [];
  const trendsByContentId = new Map(
    contents.map((item) => {
      const h1 = latestSnapshotNearBaseline(snapshots, item.id, oneHourAgo, HOUR_MS);
      const d1 = latestSnapshotNearBaseline(snapshots, item.id, oneDayAgo, 6 * HOUR_MS);
      const d7 = latestSnapshotNearBaseline(snapshots, item.id, sevenDaysAgo, DAY_MS);
      const currentInteraction = interactionTotal(item);

      return [
        item.id,
        {
          views1h: delta(item.viewCount, h1?.viewCount),
          views24h: delta(item.viewCount, d1?.viewCount),
          views7d: delta(item.viewCount, d7?.viewCount),
          interactionTotal: currentInteraction,
          interactions1h: h1 ? currentInteraction - interactionTotal(h1) : null,
          interactions24h: d1 ? currentInteraction - interactionTotal(d1) : null,
          interactions7d: d7 ? currentInteraction - interactionTotal(d7) : null,
        },
      ] as const;
    }),
  );
  const sortedContents = sort
    ? [...contents].sort((a, b) => {
        const trendA = trendsByContentId.get(a.id);
        const trendB = trendsByContentId.get(b.id);
        let result = 0;

        if (sort === "title") result = compareString(a.title, b.title, order);
        if (sort === "creatorName") result = compareString(a.creator.name, b.creator.name, order);
        if (sort === "groupName") result = compareString(a.creator.groupName, b.creator.groupName, order);
        if (sort === "viewCount") result = compareNumber(a.viewCount, b.viewCount, order);
        if (sort === "viewsTrend") {
          result = compareNullableNumber(
            trendSortValue(trendA, "views", trendWindow),
            trendSortValue(trendB, "views", trendWindow),
            order,
          );
        }
        if (sort === "interactionTotal") {
          result = compareNumber(trendA?.interactionTotal ?? 0, trendB?.interactionTotal ?? 0, order);
        }
        if (sort === "interactionsTrend") {
          result = compareNullableNumber(
            trendSortValue(trendA, "interactions", trendWindow),
            trendSortValue(trendB, "interactions", trendWindow),
            order,
          );
        }
        if (sort === "favoriteCount") result = compareNumber(a.favoriteCount, b.favoriteCount, order);
        if (sort === "publishedAt") result = compareNullableDate(a.publishedAt, b.publishedAt, order);
        if (sort === "lastFetchedAt") result = compareNullableDate(a.lastFetchedAt, b.lastFetchedAt, order);

        if (sort === "viewsTrend" || sort === "interactionsTrend") return result;
        return result || compareString(a.title, b.title, "asc");
      })
    : contents;

  function sortHref(key: ContentSortKey, defaultOrder: SortOrder = "desc") {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (group && group !== "ALL") next.set("group", group);
    if (creatorId && creatorId !== "ALL") next.set("creatorId", creatorId);
    if (from) next.set("from", from);
    if (to) next.set("to", to);
    next.set("trendWindow", trendWindow);
    next.set("sort", key);
    next.set("order", sort === key ? (order === "asc" ? "desc" : "asc") : defaultOrder);
    return `/contents?${next.toString()}`;
  }

  return (
    <div className="space-y-5">
      <section className="rounded-lg border border-black/[0.055] bg-white p-6 shadow-none">
        <h1 className="text-2xl font-semibold">内容监控库</h1>
        <p className="mt-1 text-sm text-slate-500">聚合已监控 UP 的公开视频内容和基础互动指标</p>
      </section>

      <section className="rounded-lg border border-black/[0.055] bg-white shadow-none">
        <form className="grid gap-3 border-b border-black/[0.045] p-4 lg:grid-cols-[1fr_180px_180px_130px_150px_150px_auto]">
          {sort ? <input type="hidden" name="sort" value={sort} /> : null}
          {sort ? <input type="hidden" name="order" value={order} /> : null}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input name="q" defaultValue={q} placeholder="搜索标题或 BV 号" className="pl-9" />
          </div>
          <Select name="group" defaultValue={group || "ALL"}>
            <SelectTrigger>
              <SelectValue placeholder="全部分组" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">全部分组</SelectItem>
              {groups.map((item) => (
                <SelectItem key={item.name} value={item.name}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select name="creatorId" defaultValue={creatorId || "ALL"}>
            <SelectTrigger>
              <SelectValue placeholder="全部 UP" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">全部 UP</SelectItem>
              {creators.map((creator) => (
                <SelectItem key={creator.id} value={creator.id}>
                  {creator.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select name="trendWindow" defaultValue={trendWindow}>
            <SelectTrigger>
              <SelectValue placeholder="趋势周期" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="1h">趋势 1 小时</SelectItem>
              <SelectItem value="24h">趋势 24 小时</SelectItem>
              <SelectItem value="7d">趋势 7 天</SelectItem>
            </SelectContent>
          </Select>
          <Input name="from" type="date" defaultValue={from} />
          <Input name="to" type="date" defaultValue={to} />
          <Button type="submit" variant="outline">
            <SlidersHorizontal className="size-4" />
            筛选
          </Button>
        </form>

        <Table className="min-w-[1220px]">
          <TableHeader>
            <TableRow>
              <TableHead>
                <SortHeader href={sortHref("title", "asc")} active={sort === "title"} order={order}>
                  内容
                </SortHeader>
              </TableHead>
              <TableHead>
                <SortHeader href={sortHref("viewCount")} active={sort === "viewCount"} order={order}>
                  播放量
                </SortHeader>
              </TableHead>
              <TableHead>
                <SortHeader
                  href={sortHref("viewsTrend")}
                  active={sort === "viewsTrend"}
                  order={order}
                  title={`按 ${trendWindow} 播放增长排序`}
                >
                  播放趋势
                </SortHeader>
              </TableHead>
              <TableHead>
                <SortHeader
                  href={sortHref("interactionTotal")}
                  active={sort === "interactionTotal"}
                  order={order}
                >
                  互动量
                </SortHeader>
              </TableHead>
              <TableHead>
                <SortHeader
                  href={sortHref("interactionsTrend")}
                  active={sort === "interactionsTrend"}
                  order={order}
                  title={`按 ${trendWindow} 互动增长排序`}
                >
                  互动趋势
                </SortHeader>
              </TableHead>
              <TableHead>
                <SortHeader href={sortHref("favoriteCount")} active={sort === "favoriteCount"} order={order}>
                  收藏/投币
                </SortHeader>
              </TableHead>
              <TableHead>
                <SortHeader href={sortHref("publishedAt")} active={sort === "publishedAt"} order={order}>
                  发布时间
                </SortHeader>
              </TableHead>
              <TableHead>
                <SortHeader href={sortHref("lastFetchedAt")} active={sort === "lastFetchedAt"} order={order}>
                  最近抓取
                </SortHeader>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedContents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="h-32 text-center text-slate-500">
                  暂无内容数据。执行一次监控任务后会自动入库。
                </TableCell>
              </TableRow>
            ) : (
              sortedContents.map((item) => {
                const trend = trendsByContentId.get(item.id);

                return (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <a
                          href={biliVideoUrl(item.bvid)}
                          target="_blank"
                          rel="noreferrer"
                          className="relative block h-14 w-24 shrink-0 overflow-hidden rounded-md bg-slate-100"
                        >
                          {item.coverUrl ? (
                            <Image
                              src={item.coverUrl}
                              alt=""
                              width={96}
                              height={56}
                              className="h-full w-full object-cover transition-opacity hover:opacity-85"
                            />
                          ) : null}
                          {item.durationText ? (
                            <span className="absolute bottom-1 right-1 rounded bg-black/65 px-1 text-[10px] leading-4 text-white">
                              {item.durationText}
                            </span>
                          ) : null}
                        </a>
                        <div className="min-w-0">
                          <a
                            href={biliVideoUrl(item.bvid)}
                            target="_blank"
                            rel="noreferrer"
                            className="block max-w-[430px] truncate font-medium hover:text-[var(--app-primary)]"
                          >
                            {item.title}
                          </a>
                          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                            {item.creator.avatarUrl ? (
                              <Image
                                src={item.creator.avatarUrl}
                                alt=""
                                width={20}
                                height={20}
                                className="size-5 shrink-0 rounded-full object-cover"
                              />
                            ) : (
                              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-medium text-slate-600">
                                {item.creator.name.slice(0, 1)}
                              </span>
                            )}
                            <span>{item.creator.name}</span>
                            <Badge variant="outline" className="bg-sky-50 text-sky-700">
                              {item.creator.groupName}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <NumberValue>{formatNumber(item.viewCount)}</NumberValue>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <TrendLine label="1h" value={trend?.views1h ?? null} />
                        <TrendLine label="24h" value={trend?.views24h ?? null} />
                        <TrendLine label="7d" value={trend?.views7d ?? null} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <NumberValue>{formatNumber(trend?.interactionTotal ?? 0)}</NumberValue>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        赞{" "}
                        <NumberValue className="text-xs text-slate-700">
                          {formatNumber(item.likeCount)}
                        </NumberValue>{" "}
                        · 评{" "}
                        <NumberValue className="text-xs text-slate-700">
                          {formatNumber(item.replyCount)}
                        </NumberValue>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        弹幕{" "}
                        <NumberValue className="text-xs text-slate-700">
                          {formatNumber(item.danmakuCount)}
                        </NumberValue>{" "}
                        · 分享{" "}
                        <NumberValue className="text-xs text-slate-700">
                          {formatNumber(item.shareCount)}
                        </NumberValue>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <TrendLine label="1h" value={trend?.interactions1h ?? null} />
                        <TrendLine label="24h" value={trend?.interactions24h ?? null} />
                        <TrendLine label="7d" value={trend?.interactions7d ?? null} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs">
                        <span className="text-slate-400">收藏</span>{" "}
                        <NumberValue className="text-xs text-slate-700">
                          {formatNumber(item.favoriteCount)}
                        </NumberValue>
                      </div>
                      <div className="mt-1 text-xs">
                        <span className="text-slate-400">投币</span>{" "}
                        <NumberValue className="text-xs text-slate-700">
                          {formatNumber(item.coinCount)}
                        </NumberValue>
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(item.publishedAt)}</TableCell>
                    <TableCell>{formatDateTime(item.lastFetchedAt)}</TableCell>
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
