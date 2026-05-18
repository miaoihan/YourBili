"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  Clock3,
  Home,
  LineChart,
  Settings,
  Tv,
  UserRound,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SchedulerBoot } from "@/components/scheduler-boot";

const navItems = [
  { href: "/", label: "看板", icon: Home },
  { href: "/ups", label: "UP 主管理", icon: UserRound },
  { href: "/contents", label: "内容时间线", icon: Clock3 },
  { href: "/tasks", label: "数据分析", icon: BarChart3 },
  { href: "/settings", label: "设置", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-slate-950">
      <SchedulerBoot />
      <aside className="fixed inset-y-0 left-0 hidden w-[260px] border-r border-slate-200/80 bg-white/92 px-4 py-5 shadow-[8px_0_30px_rgba(15,23,42,0.03)] lg:block">
        <div className="mb-8 flex h-3 items-center gap-2 px-1">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
        </div>

        <div className="mb-10 flex items-center gap-3 px-2">
          <div className="flex size-8 items-center justify-center rounded-md bg-[#ff0b72]/10 text-[#ff0b72] ring-1 ring-[#ff0b72]/20">
            <Tv className="size-5" />
          </div>
          <div>
            <div className="text-[15px] font-semibold tracking-normal">B站 UP 主监控系统</div>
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
                    ? "bg-[#ff0b72]/10 text-[#e40061]"
                    : "hover:bg-slate-100 hover:text-slate-950",
                )}
              >
                {active ? (
                  <span className="absolute -left-4 top-0 h-12 w-1 rounded-r-full bg-[#ff0b72]" />
                ) : null}
                <Icon className="size-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="absolute bottom-5 left-4 right-4 border-t border-slate-200/80 pt-4">
          <div className="flex items-center gap-3 rounded-lg bg-white p-2.5 shadow-[0_8px_28px_rgba(15,23,42,0.06)]">
            <div className="flex size-10 items-center justify-center rounded-full bg-[#d80061] text-sm font-semibold text-white">
              h
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-medium">han zhang</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500">专业版</span>
              </div>
              <div className="text-xs text-slate-500">有效期至 2025-12-31</div>
            </div>
            <LineChart className="ml-auto size-4 text-slate-400" />
          </div>
        </div>
      </aside>
      <main className="min-h-screen lg:pl-[260px]">
        <div className="relative mx-auto min-h-screen max-w-[1540px] px-4 py-4 sm:px-6 lg:px-6">
          <div className="pointer-events-none absolute right-8 top-4 z-20 hidden items-center gap-5 lg:flex">
            <button className="pointer-events-auto relative rounded-full p-2 text-slate-700 hover:bg-slate-100" aria-label="通知">
              <Bell className="size-5" />
              <span className="absolute right-1 top-1 size-2 rounded-full bg-[#ff0b72]" />
            </button>
            <div className="pointer-events-auto flex size-10 items-center justify-center rounded-full bg-[#d80061] text-sm font-semibold text-white shadow-sm">
              h
            </div>
          </div>

          <div className="mb-4 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 lg:hidden">
            <div className="flex items-center gap-2 font-semibold">
              <UsersRound className="size-5 text-[#ff0b72]" />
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
