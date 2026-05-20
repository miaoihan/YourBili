# YourBili - 本地 B 站 UP 主数据监控系统

YourBili 是一个专为个人开发者和数据分析爱好者设计的本地化 B 站（Bilibili）数据监控工具。它能够自动化地获取、记录并展示你所关注的 UP 主的粉丝增长、视频投稿及互动数据，所有数据均存储在本地，确保隐私与可控。

## 🛠 技术栈说明

项目采用了现代全栈开发技术栈，兼顾开发效率、运行性能与本地部署的便捷性：

### 前端 (Frontend)
- **框架**: [Next.js 15 (App Router)](https://nextjs.org/) - 利用最新的 React Server Components 和 Streaming 提高首屏加载速度。
- **语言**: [TypeScript](https://www.typescriptlang.org/) - 强类型支持，减少运行时错误。
- **样式**: [Tailwind CSS](https://tailwindcss.com/) - 原子化 CSS 框架，实现极速 UI 开发。
- **组件库**: [shadcn/ui](https://ui.shadcn.com/) - 基于 Radix UI 和 Tailwind CSS 的高质量组件。
- **图标**: [Lucide React](https://lucide.dev/) - 整洁、一致的图标集。

### 后端 (Backend)
- **运行时**: [Node.js](https://nodejs.org/) - 后端 API 与调度逻辑。
- **数据库**: [SQLite](https://www.sqlite.org/) - 轻量级本地文件数据库，无需配置数据库服务。
- **ORM**: [Prisma](https://www.prisma.io/) - 强大的数据库类型安全工具，简化数据建模与查询。
- **接口通讯**: Next.js Route Handlers (API Routes)。

### 核心能力 (Core)
- **数据抓取**: 基于标准 Fetch API，支持 B 站 **WBI 签名认证** 逻辑，模拟合法 Web 请求。
- **调度系统**: 自研本地任务调度器，支持动态时间间隔、失败指数退避、并发控制。
- **数据可视化**: 实时统计快照，记录 UP 主粉丝数、播放量等指标的波动。

---

## 🏗 项目架构解析

项目结构遵循典型的 Next.js 应用模式，并针对本地监控任务进行了模块化拆分：

### 目录结构
```text
src/
├── app/              # 页面路由与 API 接口 (Dashboard, UP管理, 任务设置)
├── components/       # UI 组件 (AppShell, 数据卡片, 表单组件)
├── lib/              # 核心逻辑
│   ├── bilibili/     # B 站 API 客户端、WBI 签名算法、数据转换工具
│   ├── monitor/      # 任务调度器核心逻辑 (Scheduler, Service, Scheduling)
│   ├── db.ts         # Prisma 客户端初始化
│   └── view-format.ts # 数据展示格式化工具
├── prisma/           # 数据库建模 (Schema)
└── data/             # 本地数据库存储文件 (.db)
```

### 核心工作流
1. **添加 UP 主**: 用户输入 UID 或空间链接，系统通过 `lib/bilibili` 抓取基础画像。
2. **任务创建**: 用户设置监控任务（如“每 30 分钟抓取一次”），任务信息存入 SQLite。
3. **自动化调度**: `Scheduler` 在前端启动时激活（通过 `SchedulerBoot` 组件），定期扫描待执行任务。
4. **数据采集**: 调度器调用 B 站接口，获取最新的视频列表和互动指标。
5. **快照存储**: 每次抓取不仅更新 UP 主状态，还会生成 `MetricSnapshot` 快照，用于后续生成增长曲线。

---

## 🚀 快速开始

### 环境准备
- Node.js 18.x 或更高版本
- pnpm (推荐) 或 npm/yarn

### 安装步骤
1. **克隆仓库**
2. **安装依赖**
   ```bash
   pnpm install
   ```
3. **初始化数据库**
   ```bash
   pnpm prisma generate
   pnpm prisma db push
   ```
4. **启动项目**
   ```bash
   pnpm dev
   ```
5. **访问地址**: 打开浏览器访问 `http://localhost:3000`

---

## 🛡 爬虫合规性与稳定性
- **低频抓取**: 默认任务间隔建议在 30 分钟以上。
- **退避机制**: 遇到限流或接口错误，系统会自动计算下次重试时间，避免暴力重试。
- **公开数据**: 本项目仅抓取 B 站公开的 Web 数据，不涉及任何需要登录、绕过风控或侵犯隐私的操作。

---

## 📜 许可证

本项目采用 [Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](LICENSE) 许可协议。

**严禁将本项目用于任何商业目的。** 本项目仅供学习与个人研究使用，请务必遵守 Bilibili 相关服务条款。
