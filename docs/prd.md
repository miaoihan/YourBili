# YourBili 本地 UP 主监控系统 v1

## Summary

- 在空目录 `/Users/zhanghan/project/com.han/YourBili` 新建本地运行的 Next.js 全栈项目，使用 TypeScript、Tailwind CSS、shadcn/ui、SQLite。
- v1 不做登录注册，只做核心后台工作台：监控任务管理、UP 主监控库、内容监控库、基础看板。
- 数据获取采用低频 B 站公开 Web JSON 接口，不做代理池、验证码绕过、账号 Cookie 抓取或反风控绕过。遇到 `-412`、限流、接口变更时记录失败并退避重试。
- 参考依据：B 站协议明确限制未经许可的自动化获取数据；BAC 文档显示投稿列表接口需要 WBI 签名且可能返回 `-412`；shadcn/ui 官方推荐 Next.js + Tailwind + App Router 初始化方式。

## Key Changes

- 技术栈：
  - `Next.js App Router` + `React` + `TypeScript`
  - `Tailwind CSS` + `shadcn/ui` + `lucide-react`
  - `Prisma` + `SQLite`，数据库文件放在本地 `data/yourbili.db`
  - `Vitest` 做核心解析、任务调度、数据归一化测试
- 页面：
  - `/` 看板：任务状态、监控 UP 数、今日新增内容、最近失败任务。
  - `/ups` UP 主监控库：添加 UID/主页链接、分组、启停监控、搜索筛选、最近抓取状态。
  - `/tasks` 监控任务管理：创建任务、选择 UP 范围、设置轮询间隔、启停、立即执行、查看最近运行日志。
  - `/contents` 内容监控库：按发布时间、UP、分组、播放量、互动数据筛选内容。
  - `/settings` 基础设置：默认轮询间隔、单次抓取上限、请求间隔、是否启用调度器。
- 数据模型：
  - `UpCreator`：`mid`、昵称、头像、简介、分组、粉丝数、获赞数、投稿数、状态、最近成功/失败时间。
  - `ContentItem`：`bvid`、`aid`、UP、标题、封面、发布时间、时长、分区、播放/弹幕/评论/收藏/投币/分享/点赞数。
  - `MonitorTask`：名称、UP 范围、间隔分钟、状态、下次执行时间、最近运行结果。
  - `MetricSnapshot`：按时间保存 UP 和内容指标快照，用于后续涨粉、播放增长计算。
  - `TaskRunLog`：任务开始/结束、成功数、失败数、错误码、错误信息。
- 后端接口：
  - `GET/POST /api/ups`，`PATCH/DELETE /api/ups/:id`
  - `GET/POST /api/tasks`，`PATCH /api/tasks/:id`，`POST /api/tasks/:id/run`
  - `GET /api/contents`
  - `GET/PATCH /api/settings`
  - `GET /api/dashboard`
- B 站数据适配层：
  - 用 `fetch` 请求 JSON 接口，不用 Puppeteer 抓页面 HTML。
  - 用户名片优先走 `https://api.bilibili.com/x/web-interface/card?mid=...`。
  - 投稿列表走 `https://api.bilibili.com/x/space/wbi/arc/search`，实现 WBI 签名和每日 key 缓存。
  - 视频详情必要时走 `https://api.bilibili.com/x/web-interface/wbi/view` 或 `view`。
  - 每个 UP 单次默认只取最近 30 条投稿，任务间请求间隔默认 2-5 秒抖动。

## Crawler Policy

- 不做“反爬绕过”。只做合规和稳定性保护：低频、缓存、退避、失败记录、可暂停。
- 不内置个人 Cookie。v1 只抓无需登录即可访问的公开数据；需要登录、风控、隐藏、权限不足的数据标记为不可用。
- 如果接口返回 `-412`、验证码、网络错误或结构变更，任务进入失败日志，不自动升级到代理、账号池或浏览器模拟。
- 后续如果要商用或高频监控，应优先申请官方授权或开放平台能力，而不是扩大爬取频率。

## Test Plan

- 单元测试：
  - UID/space 链接解析。
  - 中文数值、时间戳、B 站接口响应归一化。
  - WBI 签名参数排序、`wts`、`w_rid` 生成。
  - 任务调度：启停、下次执行时间、失败退避、不重复并发执行同一任务。
- 集成测试：
  - 使用 mock B 站响应验证添加 UP、执行任务、入库内容、生成快照。
  - 模拟 `-412`、`-403`、空投稿、接口字段缺失，确认 UI 和日志显示可读错误。
- 手动验收：
  - `pnpm dev` 启动后可在浏览器打开本地页面。
  - 添加一个 UID 后能创建任务、自动轮询、立即执行、在 UP 库和内容库看到数据。
  - 停用任务后不再自动抓取，重新启用后按下次执行时间继续。

## Assumptions

- 包管理器使用 `pnpm`，本机已有 Node `v22.22.0` 和 pnpm `8.7.5`。
- v1 只支持通过 UID 或 `space.bilibili.com/{mid}` 链接添加 UP，不做关键词搜索发现。
- UI 风格参考你给的两张图：左侧导航、白底工作台、B 站粉色强调色、表格为主，不做营销页。
- 参考来源：[B 站用户协议搜索结果](https://game.bilibili.com/licence/h5/)、[BAC 用户空间接口](https://socialsisteryi.github.io/bilibili-API-collect/docs/user/space.html)、[BAC 视频信息接口](https://socialsisteryi.github.io/bilibili-API-collect/docs/video/info.html)、[BAC WBI 签名](https://socialsisteryi.github.io/bilibili-API-collect/docs/misc/sign/wbi.html)、[shadcn/ui Next.js 安装文档](https://ui.shadcn.com/docs/installation/next)。
