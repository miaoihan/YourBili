"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardList,
  Database,
  Clock3,
  Home,
  Settings,
  UserRound,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SchedulerBoot } from "@/components/scheduler-boot";

const navItems = [
  { href: "/", label: "看板", icon: Home },
  { href: "/ups", label: "UP 主管理", icon: UserRound },
  { href: "/contents", label: "内容监控库", icon: Database },
  { href: "/timeline", label: "内容时间线", icon: Clock3 },
  { href: "/tasks", label: "监控任务", icon: ClipboardList },
  { href: "/settings", label: "设置", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-white text-slate-950">
      <SchedulerBoot />
      <aside className="fixed inset-y-0 left-0 hidden w-[260px] border-r border-[#f0f1f4] bg-[#F7F7F7] px-4 py-8 lg:block">
        <div className="mb-10 px-2">
          <div className="min-w-0">
            <div className="text-[28px] font-black leading-none tracking-normal text-slate-950">
              <span className="text-[var(--app-primary)]">Y</span>our
              <span className="text-[var(--app-primary)]">B</span>ili
            </div>
            <div className="mt-2 text-xs font-medium text-slate-500">B站UP主监控系统</div>
          </div>
        </div>

        <nav className="space-y-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex h-12 items-center gap-3 rounded-lg px-4 text-[15px] font-medium text-slate-600 transition",
                  active
                    ? "bg-[var(--app-primary-soft)] text-[var(--app-primary)]"
                    : "hover:bg-slate-100 hover:text-slate-950",
                )}
              >
                <Icon className="size-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <main className="min-h-screen bg-white lg:pl-[260px]">
        <div className="relative min-h-screen px-4 py-4 sm:px-6 lg:px-10 lg:py-9">
          <div className="mb-4 flex items-center justify-between rounded-lg border border-black/[0.055] bg-white px-4 py-3 shadow-none lg:hidden">
            <div className="flex items-center gap-2 font-semibold">
              <UsersRound className="size-5 text-[var(--app-primary)]" />
              YourBili
            </div>
            <Link href="/settings" className="text-sm text-slate-600">
              设置
            </Link>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
