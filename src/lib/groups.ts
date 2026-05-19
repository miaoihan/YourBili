import { DEFAULT_GROUP_NAME, TASK_TARGET_MODE } from "@/lib/constants";
import { prisma } from "@/lib/db";

export type CreatorGroupSummary = {
  name: string;
  description: string | null;
  sortOrder: number;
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
  await prisma.$transaction(async (tx) => {
    const [groupNames, existingGroups] = await Promise.all([
      tx.upCreator.findMany({
        distinct: ["groupName"],
        select: { groupName: true },
      }),
      tx.creatorGroup.findMany({
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { name: "asc" }],
      }),
    ]);
    const names = new Set([...groupNames.map((item) => normalizeGroupName(item.groupName)), DEFAULT_GROUP_NAME]);
    const existingNames = new Set(existingGroups.map((group) => group.name));
    let maxSortOrder = existingGroups.reduce((max, group) => Math.max(max, group.sortOrder), 0);

    for (const name of names) {
      if (!existingNames.has(name)) {
        maxSortOrder += 1024;
        await tx.creatorGroup.create({ data: { name, sortOrder: maxSortOrder } });
      }
    }

    const groups = await tx.creatorGroup.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { name: "asc" }],
    });
    const hasUninitializedOrder = groups.some((group) => group.sortOrder <= 0);
    const hasDuplicateOrder = new Set(groups.map((group) => group.sortOrder)).size !== groups.length;
    if (hasUninitializedOrder || hasDuplicateOrder) {
      await Promise.all(
        groups.map((group, index) =>
          tx.creatorGroup.update({
            where: { name: group.name },
            data: { sortOrder: (index + 1) * 1024 },
          }),
        ),
      );
    }
  });
}

export async function listCreatorGroups(): Promise<CreatorGroupSummary[]> {
  await ensureKnownGroups();

  const [groups, counts] = await Promise.all([
    prisma.creatorGroup.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.upCreator.groupBy({
      by: ["groupName"],
      _count: { _all: true },
      orderBy: { groupName: "asc" },
    }),
  ]);
  const countMap = new Map(counts.map((item) => [normalizeGroupName(item.groupName), item._count._all]));

  return groups
    .map((group) => ({
      name: group.name,
      description: group.description,
      sortOrder: group.sortOrder,
      count: countMap.get(group.name) || 0,
      createdAt: group.createdAt,
      updatedAt: group.updatedAt,
    }))
    .sort((a, b) => {
      if (a.name === DEFAULT_GROUP_NAME) return -1;
      if (b.name === DEFAULT_GROUP_NAME) return 1;
      return a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "zh-CN");
    });
}

export async function createCreatorGroup(input: { name: unknown; description?: unknown }) {
  const name = assertManageableGroupName(input.name);
  const description = typeof input.description === "string" ? input.description.trim() || null : null;
  const existing = await prisma.creatorGroup.findUnique({ where: { name } });
  if (existing) {
    throw new Error("分组名称已存在");
  }

  const maxSortOrder = await prisma.creatorGroup.aggregate({ _max: { sortOrder: true } });

  return prisma.creatorGroup.create({
    data: { name, description, sortOrder: (maxSortOrder._max.sortOrder || 0) + 1024 },
  });
}

export async function ensureCreatorGroup(nameInput: unknown) {
  const name = assertManageableGroupName(nameInput);
  const existing = await prisma.creatorGroup.findUnique({ where: { name } });
  if (existing) return existing;

  const maxSortOrder = await prisma.creatorGroup.aggregate({ _max: { sortOrder: true } });
  return prisma.creatorGroup.create({
    data: { name, sortOrder: (maxSortOrder._max.sortOrder || 0) + 1024 },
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
      create: { name, sortOrder: 1024 },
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
      create: { name, sortOrder: 1024 },
      update: {},
    });
    await tx.creatorGroup.upsert({
      where: { name: moveTo },
      create: { name: moveTo, sortOrder: 2048 },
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

export async function reorderCreatorGroups(input: { names: unknown[] }) {
  const names = input.names.map(assertManageableGroupName);
  if (new Set(names).size !== names.length) {
    throw new Error("分组排序包含重复项");
  }
  if (names[0] !== DEFAULT_GROUP_NAME) {
    throw new Error("默认分组必须排在第一位");
  }

  return prisma.$transaction(async (tx) => {
    const existingGroups = await tx.creatorGroup.findMany({ select: { name: true } });
    const existingNames = new Set(existingGroups.map((group) => group.name));
    if (names.length !== existingNames.size || names.some((name) => !existingNames.has(name))) {
      throw new Error("分组排序数据已过期，请刷新后重试");
    }

    await Promise.all(
      names.map((name, index) =>
        tx.creatorGroup.update({
          where: { name },
          data: { sortOrder: (index + 1) * 1024 },
        }),
      ),
    );

    return { reordered: true };
  });
}
