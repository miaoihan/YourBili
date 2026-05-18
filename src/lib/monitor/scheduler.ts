import { runDueTasks } from "@/lib/monitor/service";

const globalScheduler = globalThis as unknown as {
  yourBiliScheduler?: {
    started: boolean;
    timer?: NodeJS.Timeout;
    lastTickAt?: Date;
  };
};

export function ensureSchedulerStarted() {
  if (process.env.NODE_ENV === "test") return;

  if (!globalScheduler.yourBiliScheduler) {
    globalScheduler.yourBiliScheduler = { started: false };
  }

  const state = globalScheduler.yourBiliScheduler;
  if (state.started) return;

  state.started = true;
  state.timer = setInterval(() => {
    state.lastTickAt = new Date();
    runDueTasks().catch((error) => {
      console.error("[yourbili:scheduler]", error);
    });
  }, 30_000);

  state.timer.unref?.();
}

export async function tickSchedulerOnce() {
  ensureSchedulerStarted();
  globalScheduler.yourBiliScheduler!.lastTickAt = new Date();
  return runDueTasks();
}
