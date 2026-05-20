import Link from "next/link";
import { AlertTriangle, Clock3, Database, PlayCircle, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TableEmptyState } from "@/components/table-empty-state";
import { TablePagination } from "@/components/table-pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { biliVideoUrl } from "@/lib/bilibili/utils";
import { getDashboardData } from "@/lib/monitor/service";
import { parsePage, parsePageSize } from "@/lib/pagination";
import { formatDateTime, formatNumber, statusLabel } from "@/lib/view-format";

type PageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

const statCards = [
  { key: "monitoringCount", label: "监控中 UP", icon: UserRound },
  { key: "contentCount", label: "内容总数", icon: Database },
  { key: "todayContentCount", label: "今日入库内容", icon: PlayCircle },
  { key: "activeTaskCount", label: "运行中任务", icon: Clock3 },
] as const;

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const page = parsePage(params.page?.trim());
  const pageSize = parsePageSize(params.pageSize?.trim());
  const data = await getDashboardData({
    recentContentsPage: page,
    recentContentsPageSize: pageSize,
  });

  return (
    <div className="space-y-5">
      <section className="rounded-lg border border-black/[0.055] bg-white p-6 shadow-none">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-normal">数据看板</h1>
            <p className="mt-1 text-sm text-slate-500">本地低频监控 B 站 UP 主公开数据</p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link href="/tasks">查看任务</Link>
            </Button>
            <Button asChild className="bg-[var(--app-primary)] hover:bg-[var(--app-primary-hover)]">
              <Link href="/ups">添加 UP 主</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {statCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.key} className="rounded-lg">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">{item.label}</CardTitle>
                <Icon className="size-4 text-[var(--app-primary)]" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-semibold">{formatNumber(data.stats[item.key])}</div>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="rounded-lg border border-black/[0.055] bg-white shadow-none">
          <div className="flex items-center justify-between border-b border-black/[0.045] px-5 py-4">
            <div>
              <h2 className="font-semibold">最新内容</h2>
              <p className="text-sm text-slate-500">按发布时间和入库时间排序</p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/contents">全部内容</Link>
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>内容</TableHead>
                <TableHead>UP 主</TableHead>
                <TableHead>播放</TableHead>
                <TableHead>发布时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.recentContents.length === 0 ? (
                <TableRow>
                  <TableEmptyState colSpan={4}>
                    还没有内容数据，先添加 UP 主并执行一次任务。
                  </TableEmptyState>
                </TableRow>
              ) : (
                data.recentContents.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <a
                        href={biliVideoUrl(item.bvid)}
                        target="_blank"
                        rel="noreferrer"
                        className="block max-w-[420px] truncate font-medium hover:text-[var(--app-primary)]"
                      >
                        {item.title}
                      </a>
                      <a
                        href={biliVideoUrl(item.bvid)}
                        target="_blank"
                        rel="noreferrer"
                        className="block text-xs text-slate-500 hover:text-slate-900"
                      >
                        {item.bvid}
                      </a>
                    </TableCell>
                    <TableCell>{item.creator.name}</TableCell>
                    <TableCell>{formatNumber(item.viewCount)}</TableCell>
                    <TableCell>{formatDateTime(item.publishedAt)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <TablePagination
            total={data.stats.contentCount}
            page={data.recentContentsPage}
            pageSize={pageSize}
          />
        </div>

        <div className="rounded-lg border border-black/[0.055] bg-white shadow-none">
          <div className="border-b border-black/[0.045] px-5 py-4">
            <h2 className="font-semibold">最近任务运行</h2>
            <p className="text-sm text-slate-500">失败会保留错误原因并自动退避</p>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentRuns.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-slate-500">暂无运行记录</div>
            ) : (
              data.recentRuns.map((run) => (
                <div key={run.id} className="flex items-start justify-between gap-3 px-5 py-4">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{run.task?.name || "已删除任务"}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {formatDateTime(run.startedAt)} · 成功 {run.successCount} · 失败 {run.failureCount}
                    </div>
                    {run.errorMessage ? (
                      <div className="mt-1 flex items-center gap-1 text-xs text-rose-600">
                        <AlertTriangle className="size-3" />
                        {run.errorMessage}
                      </div>
                    ) : null}
                  </div>
                  <Badge variant={run.status === "SUCCESS" ? "secondary" : "outline"}>
                    {statusLabel(run.status)}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {data.failedTasks.length ? (
        <section className="rounded-lg border border-rose-200/50 bg-rose-50 px-5 py-4 shadow-none">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 size-5 text-rose-600" />
            <div>
              <h2 className="font-medium text-rose-900">存在失败任务</h2>
              <p className="mt-1 text-sm text-rose-700">
                {data.failedTasks.map((task) => `${task.name}: ${task.lastError}`).join("；")}
              </p>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
