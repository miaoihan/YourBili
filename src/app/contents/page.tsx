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
import { prisma } from "@/lib/db";
import { formatDate, formatNumber } from "@/lib/view-format";

type PageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

export const dynamic = "force-dynamic";

export default async function ContentsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const q = params.q?.trim();
  const group = params.group?.trim();
  const creatorId = params.creatorId?.trim();
  const from = params.from?.trim();
  const to = params.to?.trim();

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
    prisma.upCreator.findMany({
      distinct: ["groupName"],
      select: { groupName: true },
      orderBy: { groupName: "asc" },
    }),
  ]);

  return (
    <div className="space-y-5">
      <section className="rounded-lg bg-white p-6 shadow-[0_12px_30px_rgba(15,23,42,0.055),0_2px_8px_rgba(15,23,42,0.035)]">
        <h1 className="text-2xl font-semibold">内容监控库</h1>
        <p className="mt-1 text-sm text-slate-500">聚合已监控 UP 的公开视频内容和基础互动指标</p>
      </section>

      <section className="rounded-lg bg-white shadow-[0_12px_30px_rgba(15,23,42,0.055),0_2px_8px_rgba(15,23,42,0.035)]">
        <form className="grid gap-3 border-b border-black/[0.045] p-4 lg:grid-cols-[1fr_180px_180px_150px_150px_auto]">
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
                <SelectItem key={item.groupName} value={item.groupName}>
                  {item.groupName}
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
          <Input name="from" type="date" defaultValue={from} />
          <Input name="to" type="date" defaultValue={to} />
          <Button type="submit" variant="outline">
            <SlidersHorizontal className="size-4" />
            筛选
          </Button>
        </form>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>内容</TableHead>
              <TableHead>UP 主</TableHead>
              <TableHead>分组</TableHead>
              <TableHead>播放量</TableHead>
              <TableHead>弹幕</TableHead>
              <TableHead>评论</TableHead>
              <TableHead>发布时间</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {contents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-slate-500">
                  暂无内容数据。执行一次监控任务后会自动入库。
                </TableCell>
              </TableRow>
            ) : (
              contents.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      {item.coverUrl ? (
                        <Image
                          src={item.coverUrl}
                          alt=""
                          width={96}
                          height={56}
                          className="h-14 w-24 rounded-md object-cover"
                        />
                      ) : (
                        <div className="h-14 w-24 rounded-md bg-slate-100" />
                      )}
                      <div className="min-w-0">
                        <div className="max-w-[430px] truncate font-medium">{item.title}</div>
                        <div className="text-xs text-slate-500">
                          {item.bvid} · {item.durationText || "-"}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>{item.creator.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="bg-sky-50 text-sky-700">
                      {item.creator.groupName}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatNumber(item.viewCount)}</TableCell>
                  <TableCell>{formatNumber(item.danmakuCount)}</TableCell>
                  <TableCell>{formatNumber(item.replyCount)}</TableCell>
                  <TableCell>{formatDate(item.publishedAt)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
