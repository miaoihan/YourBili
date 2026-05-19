import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  CalendarDays,
  Download,
  MoreHorizontal,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { biliVideoUrl } from "@/lib/bilibili/utils";
import { prisma } from "@/lib/db";
import { listCreatorGroups } from "@/lib/groups";
import { cn } from "@/lib/utils";
import { formatNumber, formatSignedNumber } from "@/lib/view-format";

type PageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

type RangeKey = "today" | "7d" | "30d" | "custom";
type SortKey = "published_desc" | "published_asc" | "view_desc" | "interaction_desc";

const TIME_ZONE = "Asia/Shanghai";
const DAY_MS = 24 * 60 * 60 * 1000;
const rangeOptions: { value: RangeKey; label: string }[] = [
  { value: "today", label: "今天" },
  { value: "7d", label: "近7天" },
  { value: "30d", label: "近30天" },
];

export const dynamic = "force-dynamic";

function safeRange(value: string | undefined): RangeKey {
  if (value === "today" || value === "7d" || value === "30d" || value === "custom") return value;
  return "30d";
}

function safeSort(value: string | undefined): SortKey {
  if (
    value === "published_desc" ||
    value === "published_asc" ||
    value === "view_desc" ||
    value === "interaction_desc"
  ) {
    return value;
  }
  return "published_desc";
}

function getDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  return {
    year: parts.find((part) => part.type === "year")?.value || "1970",
    month: parts.find((part) => part.type === "month")?.value || "01",
    day: parts.find((part) => part.type === "day")?.value || "01",
  };
}

function dateKey(date: Date) {
  const parts = getDateParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function dateFromKey(key: string, endOfDay = false) {
  return new Date(`${key}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+08:00`);
}

function offsetDateKey(key: string, days: number) {
  const date = dateFromKey(key);
  date.setTime(date.getTime() + days * DAY_MS);
  return dateKey(date);
}

function formatTime(value: Date | null) {
  if (!value) return "--:--";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(value);
}

function formatDateLabel(key: string, todayKey: string) {
  if (key === todayKey) return `${key}（今天）`;
  if (key === offsetDateKey(todayKey, -1)) return `${key}（昨天）`;
  const weekday = new Intl.DateTimeFormat("zh-CN", {
    timeZone: TIME_ZONE,
    weekday: "short",
  }).format(dateFromKey(key));
  return `${key}（${weekday}）`;
}

function formatRelative(value: Date | null, now: Date, todayKey: string) {
  if (!value) return "-";
  const diff = now.getTime() - value.getTime();
  if (diff >= 0 && diff < 60 * 60 * 1000) return `${Math.max(1, Math.floor(diff / 60000))} 分钟前`;
  if (diff >= 0 && diff < DAY_MS) return `${Math.floor(diff / (60 * 60 * 1000))} 小时前`;
  const key = dateKey(value);
  if (key === todayKey) return "今天";
  if (key === offsetDateKey(todayKey, -1)) return "昨天";
  return key.slice(5);
}

function formatPercent(value: number | null) {
  if (value === null || Number.isNaN(value)) return "-";
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
}

function trendClass(value: number | null) {
  if (value === null || Number.isNaN(value)) return "text-slate-400";
  if (value > 0) return "text-rose-600";
  if (value < 0) return "text-emerald-600";
  return "text-slate-500";
}

function formatInteractionRate(item: {
  viewCount: number;
  replyCount: number;
  favoriteCount: number;
  coinCount: number;
  shareCount: number;
  likeCount: number;
}) {
  if (!item.viewCount) return "-";
  const interactions =
    item.replyCount + item.favoriteCount + item.coinCount + item.shareCount + item.likeCount;
  return `${((interactions / item.viewCount) * 100).toFixed(2)}%`;
}

function buildHref(params: URLSearchParams, changes: Record<string, string | null>) {
  const next = new URLSearchParams(params);
  Object.entries(changes).forEach(([key, value]) => {
    if (!value || value === "ALL") {
      next.delete(key);
    } else {
      next.set(key, value);
    }
  });
  const query = next.toString();
  return query ? `/timeline?${query}` : "/timeline";
}

function exportHref(input: { from: string; to: string; group: string; creatorId: string }) {
  const next = new URLSearchParams({ from: input.from, to: input.to });
  if (input.group !== "ALL") next.set("group", input.group);
  if (input.creatorId !== "ALL") next.set("creatorId", input.creatorId);
  const query = next.toString();
  return query ? `/api/contents?${query}` : "/api/contents";
}

export default async function TimelinePage({ searchParams }: PageProps) {
  const params = await searchParams;
  const urlParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) urlParams.set(key, value);
  });

  const now = new Date();
  const todayKey = dateKey(now);
  const range = safeRange(params.range);
  const sort = safeSort(params.sort);
  const group = params.group?.trim() || "ALL";
  const creatorId = params.creatorId?.trim() || "ALL";
  const customFrom = params.from?.trim();
  const customTo = params.to?.trim();

  const defaultFromKey =
    range === "today" ? todayKey : range === "7d" ? offsetDateKey(todayKey, -6) : offsetDateKey(todayKey, -29);
  const fromKey = range === "custom" && customFrom ? customFrom : defaultFromKey;
  const toKey = range === "custom" && customTo ? customTo : todayKey;
  const fromDate = dateFromKey(fromKey <= toKey ? fromKey : toKey);
  const toDate = dateFromKey(fromKey <= toKey ? toKey : fromKey, true);

  const [contents, creators, groups] = await Promise.all([
    prisma.contentItem.findMany({
      where: {
        publishedAt: { gte: fromDate, lte: toDate },
        ...(creatorId !== "ALL" ? { creatorId } : {}),
        ...(group !== "ALL" ? { creator: { groupName: group } } : {}),
      },
      include: { creator: true },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 300,
    }),
    prisma.upCreator.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    listCreatorGroups(),
  ]);

  const contentIds = contents.map((item) => item.id);
  const baselineSnapshots = contentIds.length
    ? await prisma.metricSnapshot.findMany({
        where: {
          contentId: { in: contentIds },
          capturedAt: { lte: new Date(now.getTime() - DAY_MS) },
          viewCount: { not: null },
        },
        orderBy: { capturedAt: "desc" },
      })
    : [];
  const baselineByContentId = new Map<string, (typeof baselineSnapshots)[number]>();
  baselineSnapshots.forEach((snapshot) => {
    if (snapshot.contentId && !baselineByContentId.has(snapshot.contentId)) {
      baselineByContentId.set(snapshot.contentId, snapshot);
    }
  });

  const timelineItems = contents.map((item) => {
    const baseline = baselineByContentId.get(item.id);
    const baselineViews = baseline?.viewCount ?? null;
    const viewDelta = baselineViews === null ? null : item.viewCount - baselineViews;
    const growthRate = baselineViews && baselineViews > 0 ? (viewDelta! / baselineViews) * 100 : null;
    return {
      ...item,
      viewDelta,
      growthRate,
      interactionRate: formatInteractionRate(item),
    };
  });

  const sortedItems = [...timelineItems].sort((a, b) => {
    if (sort === "published_asc") {
      return (a.publishedAt?.getTime() || 0) - (b.publishedAt?.getTime() || 0);
    }
    if (sort === "view_desc") return b.viewCount - a.viewCount;
    if (sort === "interaction_desc") {
      const aInteractions = a.replyCount + a.favoriteCount + a.coinCount + a.shareCount + a.likeCount;
      const bInteractions = b.replyCount + b.favoriteCount + b.coinCount + b.shareCount + b.likeCount;
      return bInteractions - aInteractions;
    }
    return (b.publishedAt?.getTime() || 0) - (a.publishedAt?.getTime() || 0);
  });

  const grouped = sortedItems.reduce<Map<string, typeof sortedItems>>((map, item) => {
    const key = item.publishedAt ? dateKey(item.publishedAt) : "未标记日期";
    map.set(key, [...(map.get(key) || []), item]);
    return map;
  }, new Map());
  const groupEntries = [...grouped.entries()].sort(([a], [b]) =>
    sort === "published_asc" ? a.localeCompare(b) : b.localeCompare(a),
  );

  return (
    <div className="space-y-7">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-normal">内容时间线</h1>
          <p className="mt-1 text-sm text-slate-500">按发布时间追踪已监控 UP 的公开视频内容</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={buildHref(urlParams, {})}>
              <RefreshCw className="size-4" />
              刷新
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={exportHref({ from: fromKey, to: toKey, group, creatorId })}>
              <Download className="size-4" />
              导出数据
            </Link>
          </Button>
        </div>
      </section>

      <section>
        <form className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="range" value="custom" />
          <div className="flex h-8 items-center rounded-lg border border-black/[0.055] bg-white p-0.5">
            {rangeOptions.map((option) => (
              <Link
                key={option.value}
                href={buildHref(urlParams, { range: option.value, from: null, to: null })}
                className={cn(
                  "flex h-7 items-center rounded-md px-3 text-sm text-slate-600 transition",
                  range === option.value
                    ? "bg-[var(--app-primary-soft)] text-[var(--app-primary)] ring-1 ring-[var(--app-primary-ring)]"
                    : "hover:bg-slate-50 hover:text-slate-950",
                )}
              >
                {option.label}
              </Link>
            ))}
          </div>
          <div className="flex h-8 items-center gap-2 rounded-lg border border-black/[0.055] bg-white px-3 text-sm">
            <Input
              name="from"
              type="date"
              defaultValue={fromKey}
              className="h-6 w-[128px] border-0 bg-transparent p-0 shadow-none focus-visible:ring-0"
            />
            <span className="text-slate-400">~</span>
            <Input
              name="to"
              type="date"
              defaultValue={toKey}
              className="h-6 w-[128px] border-0 bg-transparent p-0 shadow-none focus-visible:ring-0"
            />
            <CalendarDays className="size-4 text-slate-400" />
          </div>
          <Select name="group" defaultValue={group}>
            <SelectTrigger className="h-8 min-w-[170px] border-black/[0.055] bg-white">
              <SelectValue placeholder="分组筛选：按日期" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">分组筛选：按日期</SelectItem>
              {groups.map((item) => (
                <SelectItem key={item.name} value={item.name}>
                  分组筛选：{item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select name="creatorId" defaultValue={creatorId}>
            <SelectTrigger className="h-8 min-w-[150px] border-black/[0.055] bg-white">
              <SelectValue placeholder="全部 UP 主" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">全部 UP 主</SelectItem>
              {creators.map((creator) => (
                <SelectItem key={creator.id} value={creator.id}>
                  {creator.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select name="sort" defaultValue={sort}>
            <SelectTrigger className="h-8 min-w-[180px] border-black/[0.055] bg-white">
              <SelectValue placeholder="排序方式：发布时间" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="published_desc">
                排序方式：发布时间 <ArrowDown className="inline size-3" />
              </SelectItem>
              <SelectItem value="published_asc">排序方式：发布时间 ↑</SelectItem>
              <SelectItem value="view_desc">排序方式：播放量 ↓</SelectItem>
              <SelectItem value="interaction_desc">排序方式：互动量 ↓</SelectItem>
            </SelectContent>
          </Select>
          <Button type="submit" variant="outline" size="sm" className="ml-auto">
            <RefreshCw className="size-4" />
            应用
          </Button>
        </form>
      </section>

      {groupEntries.length === 0 ? (
        <section className="rounded-lg border border-dashed border-black/[0.08] py-16 text-center">
          <div className="text-sm font-medium text-slate-700">当前范围内没有内容</div>
          <p className="mt-1 text-sm text-slate-500">可以切换到近30天，或先执行一次监控任务同步内容。</p>
        </section>
      ) : (
        <div className="space-y-7">
          {groupEntries.map(([key, items]) => (
            <section key={key} className="space-y-3">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold">{formatDateLabel(key, todayKey)}</h2>
                <Badge variant="secondary" className="rounded-full bg-slate-100 text-slate-500">
                  {items.length} 条内容
                </Badge>
              </div>
              <div className="overflow-x-auto rounded-lg border border-black/[0.055] bg-white">
                <div className="min-w-[1240px]">
                  <div className="grid grid-cols-[90px_180px_minmax(460px,1fr)_120px_110px_90px_170px_40px] gap-x-8 border-b border-black/[0.045] bg-muted/60 px-5 py-3 text-xs text-slate-500">
                    <div>发布时间</div>
                    <div>UP 主</div>
                    <div>内容</div>
                    <div>播放量</div>
                    <div>24h 增长</div>
                    <div>互动率</div>
                    <div>标签</div>
                    <div />
                  </div>
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="grid min-h-[104px] grid-cols-[90px_180px_minmax(460px,1fr)_120px_110px_90px_170px_40px] items-center gap-x-8 border-b border-black/[0.045] px-5 py-4 last:border-b-0 hover:bg-slate-50/70"
                    >
                      <div>
                        <div className="font-medium">{formatTime(item.publishedAt)}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          {formatRelative(item.publishedAt, now, todayKey)}
                        </div>
                      </div>
                      <div className="flex min-w-0 items-center gap-3">
                        {item.creator.avatarUrl ? (
                          <Image
                            src={item.creator.avatarUrl}
                            alt=""
                            width={44}
                            height={44}
                            className="size-11 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-medium">
                            {item.creator.name.slice(0, 1)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{item.creator.name}</div>
                          <div className="mt-0.5 text-xs text-slate-500">
                            粉丝 {formatNumber(item.creator.followerCount)}
                          </div>
                        </div>
                      </div>
                      <div className="flex min-w-0 items-center gap-4">
                        <a
                          href={biliVideoUrl(item.bvid)}
                          target="_blank"
                          rel="noreferrer"
                          className="relative block h-[58px] w-[104px] shrink-0 overflow-hidden rounded-md bg-slate-100"
                        >
                          {item.coverUrl ? (
                            <Image src={item.coverUrl} alt="" fill sizes="104px" className="object-cover transition-opacity hover:opacity-85" />
                          ) : null}
                          {item.durationText ? (
                            <span className="absolute bottom-1 right-1 rounded bg-black/65 px-1 text-[10px] text-white">
                              {item.durationText}
                            </span>
                          ) : null}
                        </a>
                        <div className="min-w-0">
                          <a
                            href={biliVideoUrl(item.bvid)}
                            target="_blank"
                            rel="noreferrer"
                            className="line-clamp-2 text-sm font-medium leading-5 hover:text-[var(--app-primary)]"
                          >
                            {item.title}
                          </a>
                          <div className="mt-1 truncate text-xs text-slate-500">
                            <a href={biliVideoUrl(item.bvid)} target="_blank" rel="noreferrer" className="hover:text-slate-900">
                              {item.bvid}
                            </a>
                            {item.category ? ` · ${item.category}` : ""}
                          </div>
                        </div>
                      </div>
                      <div>
                        <div className="font-medium">{formatNumber(item.viewCount)}</div>
                        <div className={cn("mt-1 text-xs font-medium tabular-nums", trendClass(item.viewDelta))}>
                          {item.viewDelta === null
                            ? "-"
                            : formatSignedNumber(item.viewDelta)}
                        </div>
                      </div>
                      <div className={cn("font-medium", trendClass(item.growthRate))}>
                        {formatPercent(item.growthRate)}
                      </div>
                      <div className="font-medium">{item.interactionRate}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {item.category ? (
                          <Badge variant="secondary" className="rounded-full bg-slate-100 text-slate-600">
                            {item.category}
                          </Badge>
                        ) : null}
                        <Badge variant="secondary" className="rounded-full bg-slate-100 text-slate-600">
                          {item.creator.groupName}
                        </Badge>
                      </div>
                      <div className="flex justify-end">
                        <Button variant="ghost" size="icon-sm" aria-label="更多操作">
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
