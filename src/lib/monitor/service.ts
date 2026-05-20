import type { MonitorTask, Prisma, UpCreator } from "@prisma/client";
import { CREATOR_STATUS, DEFAULT_GROUP_NAME, RUN_STATUS, TASK_STATUS, TASK_TARGET_MODE } from "@/lib/constants";
import { fetchCreatorProfile, fetchCreatorVideos, isRiskControlError } from "@/lib/bilibili/client";
import { parseUpInput } from "@/lib/bilibili/utils";
import { ensureSettings, prisma } from "@/lib/db";
import { ensureCreatorGroup } from "@/lib/groups";
import {
  calculateFailureBackoffMinutes,
  calculateNextRunAt,
  jitterDelay,
  shouldRunTask,
} from "@/lib/monitor/scheduling";
import { clampPage, pageOffset } from "@/lib/pagination";

type SyncOptions = {
  maxVideos?: number;
};

type CreateTaskInput = {
  name: string;
  targetMode: string;
  groupName?: string | null;
  intervalMinutes: number;
  status?: string;
  creatorIds?: string[];
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function readableError(error: unknown): string {
  if (isRiskControlError(error)) return "风控校验失败";
  if (error instanceof Error) return error.message;
  return String(error);
}

export async function createOrUpdateCreatorFromInput(input: {
  upInput: string;
  groupName?: string | null;
}) {
  const mid = parseUpInput(input.upInput);
  const profile = await fetchCreatorProfile(mid);
  const groupName = input.groupName?.trim() || DEFAULT_GROUP_NAME;
  const now = new Date();

  await ensureCreatorGroup(groupName);

  const creator = await prisma.upCreator.upsert({
    where: { mid },
    create: {
      mid: profile.mid,
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      description: profile.description,
      groupName,
      status: CREATOR_STATUS.MONITORING,
      followingCount: profile.followingCount,
      followerCount: profile.followerCount,
      likeCount: profile.likeCount,
      viewCount: profile.viewCount,
      videoCount: profile.videoCount,
      lastFetchedAt: now,
      lastError: null,
    },
    update: {
      name: profile.name,
      avatarUrl: profile.avatarUrl,
      description: profile.description,
      groupName,
      status: CREATOR_STATUS.MONITORING,
      followingCount: profile.followingCount,
      followerCount: profile.followerCount,
      likeCount: profile.likeCount,
      viewCount: profile.viewCount,
      videoCount: profile.videoCount,
      lastFetchedAt: now,
      lastError: null,
    },
  });

  await prisma.metricSnapshot.create({
    data: {
      creatorId: creator.id,
      followerCount: creator.followerCount,
      followingCount: creator.followingCount,
      likeCount: creator.likeCount,
      viewCount: creator.viewCount,
      videoCount: creator.videoCount,
    },
  });

  return creator;
}

export async function syncCreatorById(creatorId: string, options: SyncOptions = {}) {
  const settings = await ensureSettings();
  const creator = await prisma.upCreator.findUniqueOrThrow({ where: { id: creatorId } });
  const maxVideos = options.maxVideos ?? settings.maxVideosPerUp;
  const now = new Date();

  let updatedCreator: UpCreator;
  try {
    const profile = await fetchCreatorProfile(creator.mid);
    updatedCreator = await prisma.upCreator.update({
      where: { id: creator.id },
      data: {
        name: profile.name,
        avatarUrl: profile.avatarUrl,
        description: profile.description,
        status: CREATOR_STATUS.MONITORING,
        followingCount: profile.followingCount,
        followerCount: profile.followerCount,
        likeCount: profile.likeCount,
        viewCount: profile.viewCount,
        videoCount: profile.videoCount,
        lastFetchedAt: now,
        lastFailedAt: null,
        lastError: null,
      },
    });

    await prisma.metricSnapshot.create({
      data: {
        creatorId: updatedCreator.id,
        followerCount: updatedCreator.followerCount,
        followingCount: updatedCreator.followingCount,
        likeCount: updatedCreator.likeCount,
        viewCount: updatedCreator.viewCount,
        videoCount: updatedCreator.videoCount,
      },
    });
  } catch (error) {
    const message = readableError(error);
    await prisma.upCreator.update({
      where: { id: creator.id },
      data: {
        status: creator.status === CREATOR_STATUS.PAUSED ? creator.status : CREATOR_STATUS.ERROR,
        lastFailedAt: new Date(),
        lastError: message,
      },
    });
    throw new Error(message);
  }

  let videos;
  try {
    videos = await fetchCreatorVideos(creator.mid, maxVideos);
  } catch (error) {
    const message = readableError(error);
    await prisma.upCreator.update({
      where: { id: creator.id },
      data: {
        status: creator.status === CREATOR_STATUS.PAUSED ? creator.status : CREATOR_STATUS.MONITORING,
        lastFailedAt: new Date(),
        lastError: `内容抓取失败：${message}`,
      },
    });
    throw new Error(`内容抓取失败：${message}`);
  }

  let contentCount = 0;
  for (const video of videos) {
    const content = await prisma.contentItem.upsert({
      where: { bvid: video.bvid },
      create: {
        bvid: video.bvid,
        aid: video.aid,
        creatorId: updatedCreator.id,
        title: video.title,
        coverUrl: video.coverUrl,
        publishedAt: video.publishedAt,
        durationText: video.durationText,
        durationSeconds: video.durationSeconds,
        category: video.category,
        viewCount: video.viewCount,
        danmakuCount: video.danmakuCount,
        replyCount: video.replyCount,
        favoriteCount: video.favoriteCount,
        coinCount: video.coinCount,
        shareCount: video.shareCount,
        likeCount: video.likeCount,
        lastFetchedAt: now,
      },
      update: {
        creatorId: updatedCreator.id,
        title: video.title,
        coverUrl: video.coverUrl,
        publishedAt: video.publishedAt,
        durationText: video.durationText,
        durationSeconds: video.durationSeconds,
        category: video.category,
        viewCount: video.viewCount,
        danmakuCount: video.danmakuCount,
        replyCount: video.replyCount,
        favoriteCount: video.favoriteCount,
        coinCount: video.coinCount,
        shareCount: video.shareCount,
        likeCount: video.likeCount,
        lastFetchedAt: now,
      },
    });

    await prisma.metricSnapshot.create({
      data: {
        contentId: content.id,
        viewCount: content.viewCount,
        danmakuCount: content.danmakuCount,
        replyCount: content.replyCount,
        favoriteCount: content.favoriteCount,
        coinCount: content.coinCount,
        shareCount: content.shareCount,
        likeCount: content.likeCount,
      },
    });
    contentCount += 1;
  }

  return { creator: updatedCreator, contentCount };
}

export async function createMonitorTask(input: CreateTaskInput) {
  const intervalMinutes = Math.max(1, Math.min(24 * 60, input.intervalMinutes));
  const targetMode = Object.values(TASK_TARGET_MODE).includes(input.targetMode as (typeof TASK_TARGET_MODE)[keyof typeof TASK_TARGET_MODE])
    ? input.targetMode
    : TASK_TARGET_MODE.ALL_ACTIVE;

  return prisma.monitorTask.create({
    data: {
      name: input.name.trim() || "未命名监控任务",
      targetMode,
      groupName: targetMode === TASK_TARGET_MODE.GROUP ? input.groupName?.trim() || DEFAULT_GROUP_NAME : null,
      intervalMinutes,
      status: input.status === TASK_STATUS.PAUSED ? TASK_STATUS.PAUSED : TASK_STATUS.ACTIVE,
      nextRunAt: calculateNextRunAt(new Date(), intervalMinutes),
      targets:
        targetMode === TASK_TARGET_MODE.SELECTED && input.creatorIds?.length
          ? {
              create: input.creatorIds.map((creatorId) => ({
                creatorId,
              })),
            }
          : undefined,
    },
    include: { targets: true },
  });
}

export async function updateMonitorTask(id: string, input: Partial<CreateTaskInput>) {
  const targetMode = input.targetMode;
  const nextTargetMode =
    targetMode && Object.values(TASK_TARGET_MODE).includes(targetMode as never) ? targetMode : undefined;

  return prisma.$transaction(async (tx) => {
    const task = await tx.monitorTask.update({
      where: { id },
      data: {
        name: input.name?.trim() || undefined,
        targetMode: nextTargetMode,
        groupName:
          nextTargetMode === TASK_TARGET_MODE.GROUP
            ? input.groupName?.trim() || DEFAULT_GROUP_NAME
            : nextTargetMode
              ? null
              : undefined,
        intervalMinutes: input.intervalMinutes
          ? Math.max(1, Math.min(24 * 60, input.intervalMinutes))
          : undefined,
        status: input.status,
      },
    });

    if (nextTargetMode === TASK_TARGET_MODE.SELECTED) {
      await tx.taskTarget.deleteMany({ where: { taskId: id } });
      if (input.creatorIds?.length) {
        await tx.taskTarget.createMany({
          data: input.creatorIds.map((creatorId) => ({ taskId: id, creatorId })),
        });
      }
    } else if (nextTargetMode) {
      await tx.taskTarget.deleteMany({ where: { taskId: id } });
    }

    return task;
  });
}

async function resolveTaskCreators(task: MonitorTask) {
  if (task.targetMode === TASK_TARGET_MODE.GROUP) {
    return prisma.upCreator.findMany({
      where: {
        groupName: task.groupName || DEFAULT_GROUP_NAME,
        status: { not: CREATOR_STATUS.PAUSED },
      },
      orderBy: { updatedAt: "desc" },
    });
  }

  if (task.targetMode === TASK_TARGET_MODE.SELECTED) {
    const targets = await prisma.taskTarget.findMany({
      where: { taskId: task.id },
      include: { creator: true },
    });
    return targets
      .map((target) => target.creator)
      .filter((creator) => creator.status !== CREATOR_STATUS.PAUSED);
  }

  return prisma.upCreator.findMany({
    where: { status: { not: CREATOR_STATUS.PAUSED } },
    orderBy: { updatedAt: "desc" },
  });
}

export async function runMonitorTask(taskId: string, options: { skipDelay?: boolean } = {}) {
  const task = await prisma.monitorTask.findUniqueOrThrow({ where: { id: taskId } });
  if (task.isRunning) {
    throw new Error("任务正在运行中，请等待本轮执行完成");
  }

  const settings = await ensureSettings();
  const startedAt = new Date();
  const runLog = await prisma.taskRunLog.create({
    data: {
      taskId,
      status: RUN_STATUS.RUNNING,
      startedAt,
    },
  });

  await prisma.monitorTask.update({
    where: { id: taskId },
    data: {
      isRunning: true,
      lastRunAt: startedAt,
    },
  });

  const details: Array<{ mid: string; name: string; status: string; message?: string }> = [];
  let successCount = 0;
  let failureCount = 0;
  let itemCount = 0;

  try {
    const creators = await resolveTaskCreators(task);

    for (const [index, creator] of creators.entries()) {
      if (index > 0 && !options.skipDelay) {
        await sleep(jitterDelay(settings.requestDelayMinMs, settings.requestDelayMaxMs));
      }

      try {
        const result = await syncCreatorById(creator.id, { maxVideos: settings.maxVideosPerUp });
        successCount += 1;
        itemCount += result.contentCount;
        details.push({ mid: creator.mid, name: result.creator.name, status: "success" });
      } catch (error) {
        failureCount += 1;
        details.push({
          mid: creator.mid,
          name: creator.name,
          status: "failed",
          message: readableError(error),
        });
      }
    }

    const finishedAt = new Date();
    const status =
      failureCount === 0 ? RUN_STATUS.SUCCESS : successCount > 0 ? RUN_STATUS.PARTIAL : RUN_STATUS.FAILED;
    const nextRunAt =
      status === RUN_STATUS.FAILED
        ? calculateNextRunAt(finishedAt, calculateFailureBackoffMinutes(failureCount))
        : calculateNextRunAt(finishedAt, task.intervalMinutes);
    const lastError = failureCount > 0 ? `${failureCount} 个 UP 抓取失败` : null;

    await prisma.$transaction([
      prisma.taskRunLog.update({
        where: { id: runLog.id },
        data: {
          status,
          finishedAt,
          successCount,
          failureCount,
          itemCount,
          errorCode: failureCount > 0 ? "PARTIAL_FAILURE" : null,
          errorMessage: lastError,
          details: JSON.stringify(details),
        },
      }),
      prisma.monitorTask.update({
        where: { id: taskId },
        data: {
          isRunning: false,
          nextRunAt,
          lastSuccessAt: successCount > 0 ? finishedAt : task.lastSuccessAt,
          lastFailedAt: failureCount > 0 ? finishedAt : null,
          lastResult: `成功 ${successCount} 个，失败 ${failureCount} 个，内容 ${itemCount} 条`,
          lastError,
        },
      }),
    ]);

    return { status, successCount, failureCount, itemCount, details };
  } catch (error) {
    const finishedAt = new Date();
    const message = readableError(error);
    await prisma.$transaction([
      prisma.taskRunLog.update({
        where: { id: runLog.id },
        data: {
          status: RUN_STATUS.FAILED,
          finishedAt,
          successCount,
          failureCount: failureCount || 1,
          itemCount,
          errorCode: "TASK_FAILED",
          errorMessage: message,
          details: JSON.stringify(details),
        },
      }),
      prisma.monitorTask.update({
        where: { id: taskId },
        data: {
          isRunning: false,
          lastFailedAt: finishedAt,
          lastError: message,
          nextRunAt: calculateNextRunAt(finishedAt, calculateFailureBackoffMinutes(1)),
        },
      }),
    ]);
    throw error;
  }
}

export async function runDueTasks() {
  const settings = await ensureSettings();
  if (!settings.schedulerEnabled) return [];

  const tasks = await prisma.monitorTask.findMany({
    where: { status: TASK_STATUS.ACTIVE },
    orderBy: { nextRunAt: "asc" },
  });

  const dueTasks = tasks.filter((task) => shouldRunTask(task));
  const results = [];
  for (const task of dueTasks) {
    results.push(await runMonitorTask(task.id));
  }
  return results;
}

export async function getDashboardData(options: { recentContentsPage?: number; recentContentsPageSize?: number } = {}) {
  await ensureSettings();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [
    creatorCount,
    monitoringCount,
    contentCount,
    todayContentCount,
    activeTaskCount,
    failedTasks,
    recentRuns,
  ] = await Promise.all([
    prisma.upCreator.count(),
    prisma.upCreator.count({ where: { status: CREATOR_STATUS.MONITORING } }),
    prisma.contentItem.count(),
    prisma.contentItem.count({ where: { createdAt: { gte: today } } }),
    prisma.monitorTask.count({ where: { status: TASK_STATUS.ACTIVE } }),
    prisma.monitorTask.findMany({
      where: { lastError: { not: null } },
      orderBy: { lastFailedAt: "desc" },
      take: 5,
    }),
    prisma.taskRunLog.findMany({
      include: { task: true },
      orderBy: { startedAt: "desc" },
      take: 8,
    }),
  ]);
  const recentContentsPageSize = options.recentContentsPageSize ?? 30;
  const recentContentsPage = clampPage(options.recentContentsPage ?? 1, contentCount, recentContentsPageSize);
  const recentContents = await prisma.contentItem.findMany({
    include: { creator: true },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    skip: pageOffset(recentContentsPage, recentContentsPageSize),
    take: recentContentsPageSize,
  });

  return {
    stats: {
      creatorCount,
      monitoringCount,
      contentCount,
      todayContentCount,
      activeTaskCount,
    },
    failedTasks,
    recentContents,
    recentContentsPage,
    recentRuns,
  };
}

export type CreatorWithCounts = UpCreator & {
  _count?: Prisma.UpCreatorCountOutputType;
};
