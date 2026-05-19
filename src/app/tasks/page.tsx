import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TaskActions } from "@/components/task-actions";
import { TaskCreateForm } from "@/components/task-create-form";
import { ensureSettings, prisma } from "@/lib/db";
import { formatDateTime, statusLabel, targetModeLabel } from "@/lib/view-format";

export const dynamic = "force-dynamic";

function statusClass(status: string, isRunning: boolean) {
  if (isRunning) return "bg-blue-50 text-blue-700 border-blue-200";
  if (status === "ACTIVE") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "ERROR") return "bg-rose-50 text-rose-700 border-rose-200";
  return "border-slate-100 bg-slate-100 text-slate-600";
}

export default async function TasksPage() {
  const [tasks, creators, groups, settings] = await Promise.all([
    prisma.monitorTask.findMany({
      include: {
        targets: { include: { creator: true } },
        runs: { orderBy: { startedAt: "desc" }, take: 2 },
      },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    }),
    prisma.upCreator.findMany({
      where: { status: "MONITORING" },
      select: { id: true, name: true, mid: true, groupName: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.upCreator.findMany({
      distinct: ["groupName"],
      select: { groupName: true },
      orderBy: { groupName: "asc" },
    }),
    ensureSettings(),
  ]);

  return (
    <div className="space-y-5">
      <section className="rounded-lg bg-white p-6 shadow-[0_12px_30px_rgba(15,23,42,0.055),0_2px_8px_rgba(15,23,42,0.035)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-semibold">监控任务</h1>
            <p className="mt-1 text-sm text-slate-500">创建任务、启停轮询、立即执行抓取</p>
          </div>
          <TaskCreateForm
            creators={creators}
            groups={groups.map((item) => item.groupName)}
            defaultInterval={settings.defaultIntervalMinutes}
          />
        </div>
      </section>

      <section className="rounded-lg bg-white shadow-[0_12px_30px_rgba(15,23,42,0.055),0_2px_8px_rgba(15,23,42,0.035)]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>任务</TableHead>
              <TableHead>范围</TableHead>
              <TableHead>间隔</TableHead>
              <TableHead>下次执行</TableHead>
              <TableHead>最近结果</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tasks.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-slate-500">
                  暂无监控任务。创建任务后可以手动执行或等待本地调度器轮询。
                </TableCell>
              </TableRow>
            ) : (
              tasks.map((task) => (
                <TableRow key={task.id}>
                  <TableCell>
                    <div className="font-medium">{task.name}</div>
                    <div className="text-xs text-slate-500">最近运行：{formatDateTime(task.lastRunAt)}</div>
                  </TableCell>
                  <TableCell>{targetModeLabel(task.targetMode, task.groupName, task.targets.length)}</TableCell>
                  <TableCell>{task.intervalMinutes} 分钟</TableCell>
                  <TableCell>{formatDateTime(task.nextRunAt)}</TableCell>
                  <TableCell>
                    <div className="max-w-64 truncate text-sm">{task.lastResult || "-"}</div>
                    {task.lastError ? <div className="max-w-64 truncate text-xs text-rose-600">{task.lastError}</div> : null}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={statusClass(task.status, task.isRunning)}>
                      {task.isRunning ? "执行中" : statusLabel(task.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <TaskActions id={task.id} status={task.status} isRunning={task.isRunning} />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
