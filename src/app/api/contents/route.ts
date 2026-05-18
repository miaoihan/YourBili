import { jsonOk } from "@/lib/http";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim();
  const creatorId = url.searchParams.get("creatorId")?.trim();
  const groupName = url.searchParams.get("group")?.trim();
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  const contents = await prisma.contentItem.findMany({
    where: {
      ...(q ? { title: { contains: q } } : {}),
      ...(creatorId ? { creatorId } : {}),
      ...(groupName ? { creator: { groupName } } : {}),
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
  });

  return jsonOk(contents);
}
