import Image from "next/image";
import { Search, SlidersHorizontal } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { UpCreateForm } from "@/components/up-create-form";
import { UpRowActions } from "@/components/up-row-actions";
import { prisma } from "@/lib/db";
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

  const [creators, groups] = await Promise.all([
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
    prisma.upCreator.findMany({
      distinct: ["groupName"],
      select: { groupName: true },
      orderBy: { groupName: "asc" },
    }),
  ]);

  return (
    <div className="space-y-8">
      <section>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-normal">UP 主管理</h1>
            <p className="mt-1 text-sm text-slate-500">管理和监控关注的 B 站 UP 主</p>
          </div>
          <UpCreateForm />
        </div>
      </section>

      <section>
        <form className="mb-7 flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input name="q" defaultValue={q} placeholder="搜索 UP 主名称或 UID" className="h-11 rounded-md border-black/[0.06] bg-white pl-9 shadow-none" />
          </div>
          <Select name="group" defaultValue={group || "ALL"}>
            <SelectTrigger className="h-11 rounded-md border-black/[0.06] bg-white shadow-none lg:w-44">
              <SelectValue placeholder="全部分组" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">全部分组</SelectItem>
              {groups.map((item) => (
                <SelectItem key={item.groupName} value={item.groupName}>
                  {item.groupName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select name="status" defaultValue={status || "ALL"}>
            <SelectTrigger className="h-11 rounded-md border-black/[0.06] bg-white shadow-none lg:w-36">
              <SelectValue placeholder="全部状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">全部状态</SelectItem>
              <SelectItem value="MONITORING">监控中</SelectItem>
              <SelectItem value="PAUSED">已暂停</SelectItem>
              <SelectItem value="ERROR">异常</SelectItem>
            </SelectContent>
          </Select>
          <Button type="submit" variant="outline" className="h-11 rounded-md border-black/[0.06] bg-white shadow-none">
            <SlidersHorizontal className="size-4" />
            筛选
          </Button>
        </form>

        <div className="overflow-x-auto">
        <Table className="min-w-[960px]">
          <TableHeader>
            <TableRow className="border-b border-black/[0.045] hover:bg-transparent">
              <TableHead className="h-12 pl-0 text-slate-700">UP 主</TableHead>
              <TableHead>分组</TableHead>
              <TableHead>粉丝数</TableHead>
              <TableHead>内容数</TableHead>
              <TableHead>最近更新</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="pr-0 text-right">操作</TableHead>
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
                  <TableCell className="pl-0">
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
                  <TableCell className="pr-0 text-right">
                    <UpRowActions id={creator.id} status={creator.status} />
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
