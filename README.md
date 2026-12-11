# JSON / 二维码

一个**零依赖、纯离线**的多工具页面：当前包含 JSON 修复与格式化、二维码生成与识别。没有构建步骤，不需要 `npm install`，不上传任何数据。

右上角的工具菜单可以切换工具；切换时网页标题、浏览器标签图标、iOS 主屏幕图标和左上角品牌会一起切换。菜单由注册表驱动，可以继续添加更多工具。右下角的圆形主题按钮用于打开 6 套界面风格；当前主题名会显示在提示与轮盘中。

## JSON

日常遇到的 JSON 很少是干净的：从聊天窗口、日志、终端、接口文档里复制出来，常常带着单引号、尾逗号、注释、全角标点，或者被转义了两三层。这个工具的目标不是"校验 JSON 哪里错了"，而是**尽量把它修好并告诉你修了什么**。

## 二维码

- 输入文本或链接，实时生成二维码；UTF-8 编码，自动选择合适的版本（1–40）
- L / M / Q / H 四档纠错
- 6 种二维码样式：跟随界面（流体渐变）、纸墨（经典方块）、靛蓝（圆点渐变）、松绿（叶形模块）、朱砂（横纹胶囊）、夜幕（菱形星夜）
- 模块形状、定位点外框与内点、双色/三色渐变分别组合，不只是换颜色；跟随界面会随主题切换配色
- 样式选择以二维码缩略图展示，所有预设均通过内置解码与浏览器条码识别验证
- 下载 PNG、复制二维码图片
- 识别图片中的二维码：点「识别」选图，或把图片拖入预览区、直接粘贴剪贴板图片
- 手机浏览器点预览栏的摄像头图标即可扫码，多摄像头设备可切换前后镜头；画面只在本地处理
- 识别优先使用浏览器自带的条码识别能力，不支持时回退到内置解码器（可处理旋转、透视、反色、噪点与 JPEG 压缩），解码全程本地完成
- 摄像头扫码需要 HTTPS 或 localhost；`file://` 下部分浏览器会拒绝摄像头权限

## 文件结构

```
index.html                    壳层：顶栏、工具容器、样式与脚本入口
assets/css/app.css            设计令牌、6 套主题、壳层组件、JSON 工具样式
assets/css/qr.css             二维码工具样式
assets/js/json-core.js        JSON 解析与修复核心
assets/js/app.js              主题系统、壳层交互、JSON 工具 UI
assets/js/qr-engine.js        二维码编码/解码引擎
assets/js/qr-ui.js            二维码工具 UI
assets/js/tools.js            工具注册表 + 顶栏切换菜单
assets/js/boot.js             初始化与快捷键
apple-touch-icon.png          JSON 工具的主屏幕图标
apple-touch-icon-qr.png       二维码工具的主屏幕图标
```

## 快速开始

1. 下载或克隆**整个目录**（保留 `assets/`）
2. 双击 `index.html` 用浏览器打开（经典脚本，`file://` 下可直接运行）
3. 把坏掉的 JSON 粘到左边，右边立刻给出修复结果；或从右上角切到「二维码」生成/识别二维码

如果浏览器限制了本地文件访问，用任意静态服务器打开即可，例如 `python3 -m http.server`。

## 新增一个工具

1. 在 `index.html` 末尾加一个容器：`<main class="workspace" id="xxxSplit" hidden>…</main>`
2. 新建功能文件（例如 `assets/js/xxx.js`，需要时再加 `assets/css/xxx.css`），并在 `index.html` 里按顺序引入（静态注册到 `TOOLS`；或运行时调用 `Toolkit.register`，该脚本需在 `tools.js` 之后加载）
3. 在 `assets/js/tools.js` 的 `TOOLS` 里加一条：

```js
{
  id: 'xxx',
  name: 'XXX',
  short: 'XXX',
  desc: '一句话说明',
  mount: 'xxxSplit',
  title: 'XXX',
  brand: 'XXX',
  favicon: 'data:image/svg+xml,…',
  appleIcon: 'apple-touch-icon-xxx.png', // 可选，iOS 添加到主屏幕的图标
  logo: '<svg …>',
  icon: TOOL_ICONS.fallback, // 或自定义 SVG 字符串
  onShow: function () { /* 可选：切换到该工具后触发 */ },
  onHide: function () { /* 可选：离开该工具时触发 */ }
}
```

菜单项、当前选中态、标题/favicon/品牌联动会自动生效。也可以在运行时调用 `Toolkit.register({...})` 动态注册；`Toolkit.apply(id)` 切换，`Toolkit.current()` 读取当前工具。

## 部署到 Cloudflare Pages

### 方式一：连接 Git 仓库（推荐，推代码即自动部署）

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**
2. 选择本仓库，**构建命令留空**，**输出目录填 `/`**
3. 保存。之后每次 `git push` 到 `main` 都会自动部署，预览分支也会生成独立预览地址

## 致谢

交互与组件设计参考 [LeiBox](https://leibox.pantoria.cn) 组件库，并全部以原生 DOM / Canvas / CSS 重写为零依赖实现：

- 柔光环形主题轮盘（soft-action-wheel）
- 像素日夜主题开关（pixel-toggle）
- 立体按压按钮（tactile-push-button）
- 360° 环形流光描边（border-beam）
- 玻璃光学分段开关（liquid-glass-navigation / glass-tab-menu）
- 弹性面板分隔条（elastic-panel-resize）
- 流体提示气泡与叠放标签（fluid-tooltip / stacked-metadata）

二维码编码与解码按 ISO/IEC 18004 自行实现，无第三方运行时代码。
