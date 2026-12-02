# JSON 修复台

一个**单文件、零依赖、纯离线**的 JSON 修复与格式化工作台。打开一个 HTML 就能用，不用装依赖、不用起服务、不上传任何数据。

日常遇到的 JSON 很少是干净的：从聊天窗口、日志、终端、接口文档里复制出来，常常带着单引号、尾逗号、注释、全角标点，或者被转义了两三层。这个工具的目标不是"校验 JSON 哪里错了"，而是**尽量把它修好并告诉你修了什么**。

```
index.html   ← 全部代码（HTML + CSS + JS，5,678 行，约 221 KB）
```

## 快速开始

1. 下载 `index.html`
2. 双击用浏览器打开（没有构建步骤，也不需要 `npm install`）
3. 把坏掉的 JSON 粘到左边，右边立刻给出修复结果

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
