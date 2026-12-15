# 鲜达校园 · 网页版

把小程序那套「校园冷链配送」原样搬到浏览器：**功能与 27 个页面一致**，安卓 / iOS 都能用，后端直接复用同一份云函数。

- 前端：**Vue 3（本地 vendored ESM 单文件）+ 零构建**，原生 CSS 设计令牌，hash 路由
- 后端：**`server/functions/api` 就是小程序那套云函数源码**，只把 `wx-server-sdk` 换成内存实现（带 JSON 持久化）
- 三种角色：学生 / 骑手 / 运营·站点，靠 `users.role` 切视图，管理端在宽屏下自动两栏
- 页面只经 `src/api/index.js` 一个出口打 `POST /api`，页面里没有裸 `fetch`

---

## 一、本地启动（不需要 npm install）

```bash
node server/index.js
```

打开 **http://localhost:5173**。首次启动会自动灌种子数据，并生成两张演示单（一张待接单、一张配送中带温度曲线）。

手机真机试：电脑和手机连同一个 Wi-Fi，浏览器打开终端里打印的局域网地址（形如 `http://192.168.x.x:5173`）。

想换端口：`PORT=8080 node server/index.js`。
想关掉演示身份切换（生产用）：`DEMO=0 node server/index.js`。

**没有 npm？没关系。** 本工程没有任何 npm 依赖，`package.json` 里只有脚本：
`npm start` / `npm run smoke` 只是 `node ...` 的别名，直接敲 node 即可。

---

## 二、三种角色怎么切

打开「我的」→ 顶部 **切换身份**，选 学生 / 兼职骑手 / 运营·站点，再进对应入口：

| 身份 | 能看到什么 |
|---|---|
| 学生用户 | 首页、分类、购物车、下单支付、订单详情（温度曲线 + 取件码）、设备租赁 |
| 兼职骑手 | 接单大厅、我的任务、任务详情（装箱/出库/取货/送达/报温度）、收益 |
| 运营 / 站点 | 商品、订单、告警、租赁核销与质检、设备台账 |

身份存在服务端（`users.role`），刷新不会丢。默认身份是 `web-demo-user`。

---

## 三、真机验证步骤

### iOS（Safari + 微信内置浏览器）
1. iPhone 连同一 Wi-Fi，Safari 打开 `http://<电脑IP>:5173`
2. 检查：顶部深色头没有压住状态栏、底部 Tab 与 Home 指示条之间留有安全区、点击无 300ms 延迟、输入框获得焦点时页面不被键盘顶乱
3. 逐页走：首页 → 点「+」加购 → 购物车 → 结算 → 提交 → 支付结果 → 订单详情（温度曲线/取件码）
4. 切「兼职骑手」→ 接单 → 任务详情 → 报温度（输入框弹数字键盘）
5. 切「运营」→ 订单/租赁/设备，横竖屏各看一次
6. 微信里打开同一地址：确认不是必须用小程序、页面能正常滚动与唤起输入法

### 安卓（Chrome + 微信内置）
1. Chrome 打开同一地址，另开「桌面版网站」对比：管理端应变成两栏宽版
2. 检查：系统返回手势能回上一页、底部导航不被手势条遮挡、深色模式下文字仍可读
3. 长按/双击不触发意外缩放（viewport 已设置）
4. 微信内置 X5/WKWebView：确认登录态、支付回调后的跳转正常

### 两个平台都要看的
- 弱网（Chrome DevTools → Network → Slow 3G）：首屏骨架屏、toast 提示不卡死
- 屏幕旋转：`100dvh` 下页面不出现空白条
- 字体放大（系统辅助功能）：按钮文字不溢出

自动化辅助（本机装的 Edge 即可）：

```bash
node tools/shot.mjs ios       # 按 iPhone 390×844 逐页截图到 shots/
node tools/shot.mjs android   # 按 Pixel 412×915
```

它走 Chrome DevTools Protocol：真机尺寸仿真 + 采集页面运行时异常，**有任何 JS 报错会直接列出来**。

---

## 四、自检与验收

```bash
node tools/smoke.js           # 49 项断言：27 个页面用到的接口全部走一遍
```

覆盖：静态资源 → 身份/角色 → 地址/首页/分类/搜索/详情 → 购物车温区校验 → 下单/幂等支付 → 骑手全流程（接单→装箱→出库→取货→报温→送达）→ 温度曲线与摘要 → 租赁闭环（下单→取货→续租→归还→质检→退押金）→ 管理端 5 页 → 权限边界。

---

## 五、配色（奶杏米 / 琥珀柠黄 / 砖红褐）

| 角色 | 色值 | 占比 | 用在哪 |
|---|---|---|---|
| **奶杏米** | `#F7EBDB`（深 `#E7D3BC`） | 60~65% | 页面底色、卡片面、输入框底、分隔线 |
| **琥珀柠黄** | `#E4A33A`（深 `#C9871F`） | 25% | 主按钮、选中态、Tab 高亮、进度、冷藏徽标、成功态 |
| **砖红褐** | `#8C4632`（浅 `#B0604A`） | 10~15% | 价格与金额、页面深色头、危险操作、冷冻徽标、告警 |

温度三档用同一色系：**冷藏=琥珀黄、冷冻=砖红褐、恒温=奶杏米深调**——温度越低颜色越重。
全部色值集中在 `src/styles/tokens.css`，组件与页面里不写死颜色。

---

## 六、目录

```
鲜达校园-web/
├─ index.html                    # import map + 挂载点
├─ vendor/vue.esm-browser.prod.js
├─ src/
│  ├─ main.js  router.js  store.js  ui.js
│  ├─ api/        # index（唯一出口）/ http / cloudbase / order / catalog / delivery / rental / admin / address
│  ├─ utils/      # money / time / temp / validate（含楼栋、站点、时段常量）
│  ├─ components/ # TabBar SegNav TopBar ProductCard TempBadge TempCurve
│  │              # StatusTimeline PickupCode EquipCard Stepper Sheet InputModal Toast EmptyState
│  ├─ styles/     # tokens / base / components / pages*(按模块拆)
│  └─ pages/      # 27 个页面
├─ server/
│  ├─ index.js    # 静态托管 + POST /api
│  ├─ runtime.js  # 把 wx-server-sdk 换掉，加载云函数；种子与演示数据
│  ├─ mock-cloud.js  # 内存数据库（AsyncLocalStorage 隔离 openid + JSON 落盘）
│  ├─ functions/  # ← 小程序那套云函数源码（api / init）
│  └─ data/db.json   # 运行时生成的本地数据
└─ tools/         # smoke.js  shot.mjs  sync-functions.js  （可选开发工具）
```

---

## 七、部署

### 0. 先分清两件事

| 方式 | 能打开的范围 | 前提 | 适合 |
|---|---|---|---|
| 局域网 `http://<电脑IP>:5173` | 同一 Wi-Fi 下的手机 | 电脑开着、同一网段 | 开发自测 |
| 临时公网隧道 `cloudflared tunnel --url http://localhost:5173` | **任何网络的手机** | 电脑开着、隧道进程活着；地址每次重启会变 | 临时给别人看 |
| **正式部署**（下面三种） | **随时随地** | 一个托管账号 | 交付 / 长期使用 |

> 局域网打不开的常见原因：电脑在用网线、手机在 Wi-Fi，根本不是同一个网段（本机就是这样：以太网 10.32.x，WLAN 已断开）。
> 先看启动 banner 里「手机:」那一行，只列**当前在用**的网卡地址。

### 0. GitHub Pages（纯静态，零成本，手机随时能开）

这个仓库可以直接发布成 GitHub Pages：把 `index.html`、`src/`、`vendor/`、`server/functions/` 一起放进仓库，
打开 `https://<用户名>.github.io/<仓库名>/` 即可。

**它在浏览器里跑后端**：Pages 只有静态文件，所以 `src/backend/` 会把 `server/functions/` 里那套云函数源码
用 40 行 require 模拟加载起来，数据库换成内存 + localStorage（`src/backend/browser-sdk.js`）。
页面 URL 带 `?backend=browser` 或域名是 `*.github.io` 时会自动走这条路。

| 能做什么 | 限制 |
|---|---|
| 27 个页面全部可用；三端切换（我的 → 切换身份）可验收 | 数据存在**本机浏览器**里：换手机/换浏览器是另一份；多人之间不互通 |
| 首次打开自动播种 + 生成两张演示单（待接单、配送中带温度曲线） | 清除浏览器数据会重置；不适合正式运营 |
| 刷新不丢数据（localStorage 持久化） | 适合演示、答辩、给同学看 |

资源全部用相对路径，所以项目页 `https://<用户名>.github.io/<仓库名>/` 也能正常加载。

### 0.1 打包发布（GitHub Pages 用，3 个请求）

首页那版是「源码直出」：浏览器要发约 100 个请求（8 CSS + 65 前端模块 + 26 云函数模块），
在慢网络上会非常慢。所以真正发布的是打包版：

```bash
node tools/build-pages.mjs     # 需要 D:\\dsh工作区\\bin\\esbuild.exe（单文件版，不走 npm install）
```

产出 `dist/`：

| 文件 | 大小 | 说明 |
|---|---|---|
| `index.html` | 1.2 KB | 引 1 个 css + 1 个 js；内联 `window.__FORCE_BROWSER_BACKEND__ = true` |
| `app.js` | 366 KB（gzip 125 KB） | 前端全部模块 + Vue + **云函数源码** + 浏览器内后端，一个文件 |
| `app.css` | 24 KB（gzip 5.9 KB） | 8 个样式合并 |
| `.nojekyll` | 0 | 关掉 Jekyll |

`app.js` 里云函数的 `require('wx-server-sdk')` 由 esbuild 解析到 `node_modules/wx-server-sdk`，
它再指向 `src/backend/sdk-global.js`（内存数据库 + localStorage）。所以线上**不需要** `server/functions/` 里的文件被浏览器逐个加载。

发布到 GitHub Pages（Pages 源是 `gh-pages` 分支）：

```bash
$env:GH_TOKEN = "github_pat_xxx"
node tools/deploy-pages.mjs
```

它会把 `gh-pages` 分支整分支替换成只剩 `dist/` 里的 4 个文件。

> 注意：`src/backend/index.js` 已经被改成「打包版」（静态 import 云函数的 CJS 源码），
> 源码直出模式下浏览器没法加载它；本地开发用 `node server/index.js` 的 HTTP 后端即可。

### 1. 走云开发（推荐，长期可用、手机随时能开）



前端调 `https://<环境ID>.service.tcloudbase.com/api`（云开发「HTTP 访问服务」），后端仍是同一套云函数，
数据库也是小程序那套云数据库——网页下的单，小程序端能看到。

**第 1 步：上传云函数**（微信开发者工具打开 `D:\dsh工作区\鲜达校园小程序`）

| 操作 | 说明 |
|---|---|
| 右键 `cloudfunctions/api` → 上传并部署（云端安装依赖） | 本次给 `api` 加了 HTTP 形态 + `x-openid` 身份兜底 |
| 右键 `cloudfunctions/init` → 上传并部署 | 本次加了 `demoSwitch: true` |
| `timer` 没改，不用动 | |

**第 2 步：开 HTTP 访问服务**（云开发控制台 → 环境 → 访问服务 / HTTP 访问服务）

1. 新建路由：路径 `/api`，资源选 **云函数 `api`**
2. 记下默认域名，形如 `https://<环境ID>.service.tcloudbase.com`
3. 跨域：把静态托管域名加入白名单（云函数自己也返回了 `Access-Control-Allow-Origin: *`，两处都放开最稳）
4. 入口可能叫「访问服务 / HTTP 访问服务 / 云接入」，以控制台实际名称为准

**第 3 步：上传网页静态文件**（云开发控制台 → 环境 → 静态网站托管）

把 `D:\dsh工作区\鲜达校园-web\cloudbase-static\` 里的三样传上去：`index.html`、`src/`、`vendor/`。

- 静态托管默认域名形如 `https://<环境ID>.tcloudbaseapp.com`
- 前端会自动识别这个域名并把接口指向 `https://<环境ID>.service.tcloudbase.com`（见 `src/config.js`）
- 用了自定义域名导致识别不了，就把 `src/config.js` 里的 `OVERRIDE` 填成你的访问服务域名再上传

**第 4 步：验收**

1. 手机任意网络打开 `https://<环境ID>.tcloudbaseapp.com`
2. 没数据就在云开发控制台 → 云函数 → `init` → 云端测试，传 `{"action":"seed"}`
3. 首页应出商品；「我的 → 切换身份」可切骑手 / 管理员
4. 自测：`node tools/http-mode-test.js`（15 项，验证 HTTP 形态与身份）

**两个必须知道的点**

- **Web 端身份是浏览器生成的**：云开发 HTTP 访问服务拿不到微信 OPENID，前端在 localStorage 生成一个稳定的
  `web-xxxx` 放进 `x-openid` 头（`src/api/http.js`）。它只能用于演示/验收，**上线前要换成微信登录或自定义登录**。
- **演示身份切换**由 `config.demoSwitch` 控制（默认 `true`），上线前在云数据库 `config` 集合里改成 `false`。

### 2. 临时公网预览（本机自带 Cloudflare 隧道）

```bash
# 终端 1
node server/index.js
# 终端 2
cloudflared tunnel --url http://localhost:5173
```

终端 2 会打印一个 `https://xxx.trycloudflare.com`，手机用这个地址、任何网络都能打开。
**注意**：电脑关机/合盖/关掉终端，地址立刻失效；重启后地址会变。要长期用，走下面的正式部署。


### 方案 A：单进程（最简单，推荐）

```bash
# 任意有 Node 18+ 的机器
node server/index.js              # 默认 0.0.0.0:5173
```

- 前面挂 Nginx / Caddy 做 HTTPS 反代到 `127.0.0.1:5173`
- 记得设 `PORT`、`DEMO=0`（关掉演示身份切换），并把 `server/data/` 挂成持久卷
- 健康检查用 `GET /health`

Nginx 片段：

```nginx
server {
  listen 443 ssl http2;
  server_name your.domain.com;
  location / {
    proxy_pass http://127.0.0.1:5173;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

### 方案 B：静态文件 + 独立后端

`index.html / src / vendor` 全是静态文件，直接扔 OSS / CDN / Vercel。
把 `src/api/http.js` 里的 `/api` 改成后端绝对地址，并在后端 `server/index.js` 的 `OPTIONS` 与响应头里放开 CORS（已预留 `access-control-allow-*`）。

### 方案 C：继续用微信云开发（可选）

网页端也直连云函数：

1. 云开发控制台 → 环境 → 开启「Web 应用」，把站点域名加入**安全域名**，开启**匿名登录**
2. `index.html` 里加一行 `<script src="https://static.cloudbase.net/cloudbase-js-sdk/2.x/cloudbase.full.js"></script>`
3. `src/api/index.js` 顶部把 `import { httpCall } from './http.js'` 换成 `import { initCloudbase, cloudbaseCall } from './cloudbase.js'`，并调用 `initCloudbase('<环境ID>')`

云函数侧只需要 `server/functions/api/auth.js` 里那一行 openid 兜底（`OPENID || UID`），其余代码不动。

---

## 八、和小程序那边的对应关系

| 小程序 | 网页版 |
|---|---|
| `wx.cloud.callFunction({name:'api'})` | `POST /api { action, data }` |
| `app.json` 的 27 个页面 | `src/router.js` 的 27 条路由（hash） |
| tabBar 5 项 | `components/TabBar.js` |
| `wx.scanCode` | 输入框手动输码（`promptText`），不支持的浏览器也能用 |
| `wx.login` | 服务端 openid（演示：`demo.setRole`；生产：CloudBase 匿名 uid） |
| 订阅消息 | 站内通知（云函数里已留 `notify.send` 挂载点） |
| 自定义组件 | `src/components/*.js`（同样的职责划分） |

云函数有改动时，跑一条命令同步：

```bash
node tools/sync-functions.js
```

---

## 九、交互上刻意做的减法

- 首页商品卡右下角「+」**直接加购**，不进详情、不弹窗
- 结算页自动带默认地址与最近时段，**一屏一个主按钮**
- 温度上报给 4 个快捷值（4.0 / 6.0 / 12.0 / -18.0），**一次点击提交**
- 租赁天数用步进器，市场 → 详情 → 确认只 3 屏
- 管理端取货/归还核销：**一个输入框 + 回车**，不用点进详情
- 底部 Tab 常驻 + 分段导航，全站没有二级菜单
- 深色头只用在页面首屏，滚动后内容区保持奶杏米底，长时间看不累
