import { DEFAULT_GROUP_NAME, TASK_TARGET_MODE } from "@/lib/constants";
import { prisma } from "@/lib/db";

export type CreatorGroupSummary = {
  name: string;
  description: string | null;
  count: number;
  createdAt: Date | null;
  updatedAt: Date | null;
};

export function normalizeGroupName(value: unknown) {
  const name = typeof value === "string" ? value.trim() : "";
  return name || DEFAULT_GROUP_NAME;
}

function assertManageableGroupName(value: unknown) {
  const name = normalizeGroupName(value);
  if (name === "ALL") {
    throw new Error("分组名称不能使用 ALL");
  }
  if (name.length > 32) {
    throw new Error("分组名称不能超过 32 个字符");
  }
  return name;
}

async function ensureKnownGroups() {
  const groupNames = await prisma.upCreator.findMany({
    distinct: ["groupName"],
    select: { groupName: true },
  });
  const names = new Set([DEFAULT_GROUP_NAME, ...groupNames.map((item) => normalizeGroupName(item.groupName))]);

  await Promise.all(
    [...names].map((name) =>
      prisma.creatorGroup.upsert({
        where: { name },
        create: { name },
        update: {},
      }),
    ),
  );
}

export async function listCreatorGroups(): Promise<CreatorGroupSummary[]> {
  await ensureKnownGroups();

  const [groups, counts] = await Promise.all([
    prisma.creatorGroup.findMany({ orderBy: { name: "asc" } }),
    prisma.upCreator.groupBy({
      by: ["groupName"],
      _count: { _all: true },
      orderBy: { groupName: "asc" },
    }),
  ]);
  const countMap = new Map(counts.map((item) => [normalizeGroupName(item.groupName), item._count._all]));

  return groups.map((group) => ({
    name: group.name,
    description: group.description,
    count: countMap.get(group.name) || 0,
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
  }));
}

export async function createCreatorGroup(input: { name: unknown; description?: unknown }) {
  const name = assertManageableGroupName(input.name);
  const description = typeof input.description === "string" ? input.description.trim() || null : null;
  const existing = await prisma.creatorGroup.findUnique({ where: { name } });
  if (existing) {
    throw new Error("分组名称已存在");
  }

  return prisma.creatorGroup.create({
    data: { name, description },
  });
}

export async function renameCreatorGroup(input: { name: unknown; nextName: unknown }) {
  const name = assertManageableGroupName(input.name);
  const nextName = assertManageableGroupName(input.nextName);
  if (name === DEFAULT_GROUP_NAME) {
    throw new Error("默认分组不能重命名");
  }
  if (name === nextName) {
    return prisma.creatorGroup.findUniqueOrThrow({ where: { name } });
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.creatorGroup.findUnique({ where: { name: nextName } });
    if (existing) {
      throw new Error("目标分组名称已存在");
    }

    await tx.creatorGroup.upsert({
      where: { name },
      create: { name },
      update: {},
    });
    const group = await tx.creatorGroup.update({
      where: { name },
      data: { name: nextName },
    });
    await tx.upCreator.updateMany({
      where: { groupName: name },
      data: { groupName: nextName },
    });
    await tx.monitorTask.updateMany({
      where: { targetMode: TASK_TARGET_MODE.GROUP, groupName: name },
      data: { groupName: nextName },
    });
    return group;
  });
}

export async function deleteCreatorGroup(input: { name: unknown; moveTo?: unknown }) {
  const name = assertManageableGroupName(input.name);
  const moveTo = assertManageableGroupName(input.moveTo);
  if (name === DEFAULT_GROUP_NAME) {
    throw new Error("默认分组不能删除");
  }
  if (name === moveTo) {
    throw new Error("迁移目标不能是当前分组");
  }

  return prisma.$transaction(async (tx) => {
    await tx.creatorGroup.upsert({
      where: { name },
      create: { name },
      update: {},
    });
    await tx.creatorGroup.upsert({
      where: { name: moveTo },
      create: { name: moveTo },
      update: {},
    });
    await tx.upCreator.updateMany({
      where: { groupName: name },
      data: { groupName: moveTo },
    });
    await tx.monitorTask.updateMany({
      where: { targetMode: TASK_TARGET_MODE.GROUP, groupName: name },
      data: { groupName: moveTo },
    });
    await tx.creatorGroup.delete({ where: { name } });
    return { deleted: true, movedTo: moveTo };
  });
}
