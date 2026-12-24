# 月影一夜狼人

一款支持 **3–10 人房间码联机**的中文一夜狼人杀聚会游戏。玩家无需注册，使用各自的手机或电脑，即可完成创建／加入房间、私密身份、夜晚行动、讨论、投票、结算与重开；不需要真人法官。

- **完整需求与验收标准**：[docs/需求说明.md](docs/需求说明.md)
- **技术栈**：React 19 · TypeScript · Vite · Hono · tRPC · Drizzle ORM · MySQL
- **音频与素材许可**：[CREDITS.md](CREDITS.md)

## 项目截图

![月影一夜狼人三人联机大厅：房间码、座位、准备状态、语音法官、氛围音乐、讨论时长与自定义牌组](docs/images/project-lobby.png)

截图为真实浏览器中的三人联机大厅，并非静态设计稿。

## 核心玩法

采用经典基础角色：狼人、爪牙、守夜人、预言家、强盗、捣蛋鬼、酒鬼、失眠者、村民、猎人和皮匠。牌组始终为“实际玩家人数＋三张中央牌”，支持自定义牌组、3／5／8 分钟讨论、平票处决、猎人额外处决、无狼局以及皮匠特殊胜负。

### 一局流程

1. 房主创建村庄，分享六位房间码或邀请链接。
2. 玩家输入昵称与房间码加入；大厅可改名，所有人准备后由房主开局。
3. 每人播放并听完身份主持，至少翻开一次私密身份牌后确认；牌面可随时重新盖上。
4. 按主持顺序完成夜晚行动。牌组包含的夜晚角色全部播报，即使角色留在中央也不跳过。
5. 天亮后自由讨论；倒计时结束自动投票，房主也可提前发起投票。
6. 每人投一名其他玩家，全部提交后自动结算，展示最终身份、中央牌、行动记录与胜负。
7. 房主可原班人马重开、返回大厅调整配置，或在任意阶段重置牌局。

### 主持、音频与隐私

- 夜晚顺序固定为：**狼人 → 爪牙 → 守夜人 → 预言家 → 强盗 → 捣蛋鬼 → 酒鬼 → 失眠者**，只保留本局牌组实际包含的角色。
- 每幕先进行五秒中文人声倒计时“五、四、三、二、一”，再播放对应主持；支持立即播放、暂停、继续与重播。
- 空角色幕与有角色幕遵循相同最短时长；有人持有角色且未完成行动时不会强制跳过。不公开真实行动人数或座位完成状态，避免从流程推断中央牌。
- 预言家只保存验牌当时的身份；结算时才展示同一张牌的最终身份对照。
- 同一房间重开时使用安全随机洗牌与跨局身份避让，优先减少与上一局重复，同时保留随机性。
- 背景音乐为应用内置轻柔钢琴曲；主持与倒计时使用内置预录 MP3，不依赖运行时在线语音合成。播放语音时自动压低音乐。
- 浏览器要求首次用户交互后才能播放声音；可点击创建／加入房间或音频控件解锁。

## 本地开发

### 环境要求

- Node.js 20 或兼容的更新 LTS 版本
- npm 10+
- MySQL 8.0+，或兼容 MySQL 协议的数据库（TiDB 也可使用）
- 一个专用空数据库；不要使用存有其他业务数据的库做初始化测试

### 安装与配置

```bash
npm ci
cp .env.example .env
```

编辑 `.env`，至少设置：

```dotenv
APP_ID=moonlit-one-night-werewolf
APP_SECRET=请替换为至少32字节的随机字符串
DATABASE_URL=mysql://user:password@127.0.0.1:3306/moonlit_onuw
```

可用以下命令生成随机密钥，并将输出自行填入 `.env`：

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### 初始化数据库并启动

```bash
npm run db:push
npm run dev
```

访问 `http://localhost:3000`。`npm run dev` 会同时启动 Vite 前端与 Hono API，不需要另开 API 服务。

> `db:push` 用于专用空库的首次建表和受控 schema 同步。执行前应备份数据库并检查变更；不要对生产数据使用 `--force`，不要删除业务表。

## 质量检查

```bash
npm run check   # TypeScript 类型检查
npm run lint    # ESLint
npm test        # Vitest 游戏规则测试
npm run build   # 前端、PWA 与生产服务端构建
```

当前测试覆盖投票与胜负、角色行动、预言家身份快照、全部夜晚角色的空幕与行动幕、3／6／10 人连续重开、身份避让、房间重置和隐私裁剪。

## 架构说明

### 总体架构

```mermaid
flowchart LR
  subgraph Client[每个玩家的浏览器]
    UI[React 页面与身份牌组件]
    Room[房间状态与 1.5 秒短轮询]
    Media[音乐 / 主持 / 倒计时音频]
    Local[localStorage 座位凭证]
  end

  subgraph Server[Node.js 单进程服务]
    Hono[Hono 请求入口]
    TRPC[tRPC Router + Zod 校验]
    Engine[纯函数游戏引擎]
    Store[事务与房间行锁]
    Projection[按玩家生成安全 RoomView]
  end

  DB[(MySQL / TiDB)]
  Assets[内置图标、钢琴曲与预录语音]

  UI --> Room
  Room -->|创建、加入、行动、投票| TRPC
  Room -->|GET room.sync，每 1.5 秒| Hono
  Hono --> TRPC
  TRPC --> Engine
  Engine --> Store
  Store -->|事务 + SELECT ... FOR UPDATE| DB
  Engine --> Projection --> Room
  Media --> Assets
  UI <--> Local
```

项目采用**真实短轮询**，没有伪装 WebSocket。玩家操作通过 tRPC 提交；房间同步由客户端每 1.5 秒请求一次。服务端的定时换幕与讨论结束在收到同步或操作时依据时间戳推进，因此不依赖某个浏览器持续在线。

### 权威状态与安全视图

- `RoomState` 是服务端完整状态，包含 token、起始／当前身份、中央牌、私密知识和跨局身份历史。
- `RoomView` 是发给单个玩家的安全视图。除结算阶段外，不公开其他玩家的身份、投票目标或中央牌。
- 玩家身份由 `playerId＋随机 UUID token` 验证；凭证仅保存在原设备 localStorage，不进入邀请链接。
- `roleHistory`、token 和私密夜晚信息不会进入 `PublicPlayer`／`RoomView`。
- 每次房间操作在 MySQL 事务内锁定对应房间行，再执行引擎、递增版本并保存，避免并发操作覆盖彼此。

### 关键目录

```text
contracts/game.ts          共享角色、阶段、RoomState / RoomView 与校验常量
src/pages/Home.tsx        页面编排与大厅、身份、讨论、投票、结算流程
src/components/game/      座位、卡牌、牌组、音乐、主持等游戏组件
src/game/useRoom.ts       座位凭证、tRPC 操作与短轮询
src/game/useVoiceJudge.ts 主持状态机、五秒倒计时与换段取消
src/game/audio.ts         真实音乐播放、音量、静音与操作音效
api/roomRouter.ts         tRPC 输入校验与房间操作入口
api/game/engine.ts        权威规则、发牌、行动、换幕、投票与结算
api/game/store.ts         房间码、数据库事务、行锁与持久化
api/game/engine.test.ts   游戏规则与隐私回归测试
db/schema.ts              MySQL 房间表
public/audio/             内置氛围音乐
public/voice/             中文主持与五段预录倒计时
scripts/finalize-build.mjs 静态资源读回与 PWA 清单校验
docs/                     需求说明与项目截图
```

## 生产部署

### 直接部署到 Node.js

```bash
npm ci
npm run check
npm test
npm run build
NODE_ENV=production PORT=3000 npm start
```

生产进程读取同一目录下的 `.env` 或运行环境变量。必须由部署平台注入 `APP_ID`、`APP_SECRET` 和 `DATABASE_URL`；不要把 `.env` 提交到 Git。服务启动后，HTTP `GET /` 返回 200 即可作为基础存活检查。

### Docker 部署

```bash
docker build -t moonlit-onuw .
docker run -d \
  --name moonlit-onuw \
  --restart unless-stopped \
  -p 3000:3000 \
  -e APP_ID=moonlit-one-night-werewolf \
  -e APP_SECRET='替换为生产随机密钥' \
  -e DATABASE_URL='mysql://user:password@mysql-host:3306/moonlit_onuw' \
  moonlit-onuw
```

容器内监听 `3000` 端口，可通过 `PORT` 修改。镜像运行阶段不携带源码中的 `.env`、`.git` 或 `node_modules`。数据库须从容器网络可达；数据库初始化／升级仍由部署流程单独执行。

### 发布前检查

- 已备份数据库，并在专用环境中验证建表或升级。
- HTTPS 已启用；生产服务与数据库连接不暴露在不可信网络中。
- `APP_SECRET` 为独立随机值，没有写入源码、截图或日志。
- 三台独立浏览器可创建／加入同一房间，并完成身份、夜晚、投票和结算。
- 已用真实设备或触控模拟验证音乐与主持播放；浏览器自动播放限制属于正常行为。
- 回退时保留数据库备份，不通过删表恢复。

## 许可与署名

氛围音乐为 Kevin MacLeod 的《Meditation Impromptu 02》，采用 CC BY 4.0；应用内规则手册同步展示作者、来源和许可。具体来源、修改说明及其他素材信息见 [CREDITS.md](CREDITS.md)。
