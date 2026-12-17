# 💸 破产俱乐部 · Bankruptcy Club

> **领 10 亿资产包，把它败光，越快越光荣。**

一款把"赚钱"目标彻底反转的多人在线模拟经营游戏。你接手一位梗化大佬的 10 亿资产包，目标不是保值增值，而是**用最快的速度、最花式的方式把它亏光**——在真实新闻驱动的虚拟大厂股市里，和全服玩家比谁先破产、谁败得更有排面。

- **Fun Hypothesis**：把经营游戏的胜负函数反转成"亏光最快"，让运气和"作死创意"成为真正的技能。
- **零压力入门**：躺平有惩罚，主动操作才有活路；一局以破产终局，没有收官按钮。
- **可复现**：所有随机数可注入 seed，方便 Monte Carlo 校准与平衡验证。

---

## 📷 实机截图

| 落地页 | 新手引导 |
|:---:|:---:|
| ![落地页](docs/screenshots/01-landing.png) | ![新手引导](docs/screenshots/02-onboarding.png) |

| 败家主场（控制台） | 股市交易 |
|:---:|:---:|
| ![败家主场](docs/screenshots/03-dashboard.png) | ![股市交易](docs/screenshots/04-trading.png) |

> 截图来自 v6 实战测试环境（`测试员` 账号，第 23 轮 / 第 31 tick）。

---

## ✨ 功能特点

### 1. 目标反转：比谁亏得快
- 接手 **8 位梗化 CEO**（雷总 / 小马 / 校长 / 强子 / 一鸣 / 贾老板 / 马老师 / 老罗），每人 10 亿，资产结构各异（现金 / 正股 / 锁定股权 / 地产）。
- 破产判定：`净资产 ≤ 0` 或 `负债 / 总资产 > 90%`；判定与展示共用同一 `computeRunNetWorth`，杜绝数据漂移。
- 一局没有收官：破产按「破产前一轮」自动定格入榜，整季保留，复活后从零重新冲榜。

### 2. 六大排水口（主动作死工具）
| 排水口 | 机制 |
|---|---|
| 妖股 | 8 只全虚构妖股，约 90% tick 阴跌（−5%~−15%），10% 妖涨（+30%~+80%） |
| 风口盲盒 | 投入后多数归零，下一 tick 开奖，搏一把妖涨 |
| 奢靡消费 | 9 件商品，纯现金沉没，产出「排面值」 |
| 事件卡 | 每周发牌，厄运 : 好运 ≈ 3 : 1，好运卡反而拖慢你破产 |
| 加杠杆 | 银行授信，利息滚雪球，负债率过高直接翻车 |
| 现金通胀税 | 每 tick 现金自动缩水，躺着也在亏 |

### 3. 躺平惩罚：逼你主动败家
连续无操作会触发「闲得发慌」罚没，最终直接破产——这是"必须主动作死"设计意图的守门员。

| 参数 | 值 | 说明 |
|---|---|---|
| `IDLE_PENALTY_TICKS` | 4 | 连续 4 tick（1 天）无操作触发罚没 |
| `IDLE_PENALTY_RATE` | 0.5 | 每次罚没净资产 50% |
| `IDLE_BANKRUPT_TICKS` | 8 | 连续 8 tick（2 天）无操作直接破产 |

### 4. 8 位 CEO 专属技能
勇气盲盒（×2）、重抽卡、贵族高管、钞能力、算法推荐、下周回国（离岸）、首席体验官（排面 ×2）、行业冥灯——每位 CEO 都有一套独特的败家流派。

### 5. 死亡回放 + 名人堂
- 破产瞬间生成资产曲线 + 败因饼图 + 墓志铭。
- 可分享 1080×1920 竖版海报，名人堂点赞，花样榜按"败因种类数 × 点赞"排名。

### 6. 四榜竞速
破产速度榜 / 败家传说榜 / 亏幅榜 / 花样榜，多局成绩同榜展示（以 `runId` 为行 key）。

### 7. 新闻驱动市场
公共 DailyHotAPI 抓取真实新闻，分类器把事件打到虚拟公司股价上；抓取失败自动降级为内置模拟新闻库，离线也能完整游玩。

---

## 🎯 使用场景

- **休闲竞技**：5~30 分钟一局，和朋友比谁先破产、谁死得更有创意。
- **梗文化娱乐**：大厂梗化角色与虚构妖股，纯属虚构、对号入座概不负责。
- **玩法实验 / 数值研究**：seed 可复现 + `npm run simulate` 一键跑 Monte Carlo，观察不同策略破产率。
- **全栈练手项目**：Next.js App Router + Prisma + SQLite 的完整全栈范例，含认证、cron、Canvas 分享图。

---

## 🚀 运行方式

### 环境要求
- Node.js ≥ 18（建议 20 LTS）
- npm ≥ 9
- 无需外部数据库，SQLite 文件本地生成

### 本地启动

```bash
npm install
cp .env.example .env          # 可选：按需修改，不填也有默认值
npm run db:push               # 初始化 SQLite（prisma/dev.db）
npm run db:seed               # 灌入公司 / 妖股 / 8 CEO / 3 测试玩家
npm run dev                   # http://localhost:3000
```

测试玩家：`新手小明` / `杠杆老王` / `瓜田猹`，密码 `123456`。

### 手动推进游戏时间
游戏世界默认静止，由 tick（= 6 小时）驱动。三种推法任选：

1. **页面按钮**：首页行情区右上角「⏩ 推进 1 tick」「快进 1 天」
2. **API**：`curl -X POST localhost:3000/api/dev/tick -H 'Content-Type: application/json' -d '{"ticks":10}'`
3. **命令行**：`npm run tick -- 10`

### 生产部署

```bash
npm install
cp .env.example .env          # 务必修改 CRON_SECRET 为随机串
npm run db:push && npm run db:seed
npm run build
npm run start -- -p 3000      # 或由平台注入 PORT
```

如需自动推进时间，用 cron 每 6 小时调用一次：

```bash
curl -X POST https://你的域名/api/cron/tick -H "x-cron-secret: $CRON_SECRET"
```

> 本项目在 `next.config.mjs` 开启了 `instrumentationHook`，部署环境无外部 cron 时游戏时间也会自驱动推进。

### Monte Carlo 校准

```bash
npm run simulate   # 100 run × 5 策略 × 1 赛季，输出破产率报告
```

当前基线（28 tick / 赛季）：躺平党 100%（2 天躺平必死）、保守党 20%、激进/杠杆/妖股党 0%（频繁操作避开躺平惩罚）。核心验收：**躺平党破产率 > 90%**。

---

## ⚙️ 配置说明

复制 `.env.example` 为 `.env` 后按需修改：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `DATABASE_URL` | `file:./dev.db` | SQLite 数据库路径（相对 prisma/ 解析） |
| `DAILYHOT_API_URL` | `https://api-hot.imsyy.top` | 新闻源；失败自动降级内置模拟新闻 |
| `CRON_SECRET` | `change-me-to-a-random-string` | `/api/cron/tick` 的鉴权头，生产务必改随机串 |
| `SESSION_TTL` | `604800` | 会话有效期（秒），默认 7 天 |

全部游戏平衡数值集中在 `src/config/tuning.ts`，内容文案在 `src/config/content.ts`，改数值不需要动引擎代码。

---

## 📁 项目结构

```
.
├── prisma/schema.prisma          # 数据模型（SQLite 兼容，可平滑迁 PostgreSQL）
├── scripts/
│   ├── seed.ts                   # 种子数据
│   ├── simulate.ts               # Monte Carlo 校准
│   └── tick.ts                   # 命令行推进时间
├── docs/
│   ├── screenshots/              # 实机截图（README 引用）
│   ├── v4-玩法机制设计.md
│   ├── v5-规划-团队评审.md
│   └── 玩法评审 / 增强方案 / 玩法介绍
└── src/
    ├── config/                   # tuning.ts（数值）/ content.ts（内容）/ roles / spindoctor
    ├── core/                     # 引擎：股价 / run / 事件卡 / 技能 / 回放 / 榜单 / 贷款
    ├── news/                     # 新闻抓取 / 分类 / 降级
    ├── lib/                      # 认证 / db / 格式化
    ├── components/               # UI 组件（RunPanel / CardHand / ShareCard 等）
    └── app/                      # App Router 页面 + API 路由
```

完整迭代记录见 [CHANGELOG.md](CHANGELOG.md)。

---

## 🛠 技术栈

- **Next.js 14**（App Router）+ **TypeScript**，单仓库全栈
- **Prisma + SQLite**（schema 兼容 PostgreSQL 平滑迁移）
- **TailwindCSS**（无重型 UI 库）、SVG 手绘 sparkline、Canvas 分享图
- 认证：昵称 + 密码（bcrypt）+ cookie session
- 随机数可注入 seed，结果可复现

---

## ⚠️ 内容红线与免责声明

- CEO 一律**梗化名**，不出现真实姓名 / 照片 / 可识别履历。
- 妖股名、盲盒项目名全虚构，不含真实品牌词；资产结构只做"暗示原型"，不对号入座。
- 游戏中公司、CEO、股价、事件均为虚构娱乐，**不构成任何投资建议**。
