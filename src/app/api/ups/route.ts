import { z } from "zod";
import { DEFAULT_GROUP_NAME } from "@/lib/constants";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/db";
import { createOrUpdateCreatorFromInput } from "@/lib/monitor/service";

const createUpSchema = z.object({
  upInput: z.string().min(1),
  groupName: z.string().optional(),
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const search = url.searchParams.get("q")?.trim();
  const groupName = url.searchParams.get("group")?.trim();
  const status = url.searchParams.get("status")?.trim();

  const creators = await prisma.upCreator.findMany({
    where: {
      ...(search
        ? {
            OR: [
              { name: { contains: search } },
              { mid: { contains: search } },
              { description: { contains: search } },
            ],
          }
        : {}),
      ...(groupName ? { groupName } : {}),
      ...(status ? { status } : {}),
    },
    include: { _count: { select: { contents: true } } },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
  });

  return jsonOk(creators);
}

export async function POST(request: Request) {
  try {
    const body = createUpSchema.parse(await request.json());
    const creator = await createOrUpdateCreatorFromInput({
      upInput: body.upInput,
      groupName: body.groupName || DEFAULT_GROUP_NAME,
    });
    return jsonOk(creator, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
