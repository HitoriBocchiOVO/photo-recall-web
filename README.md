# photo-recall-web

照片时间胶囊客户端。**uni-app (Vue3) + H5 原型两套并存**：

后端在独立仓库 [photo-recall](https://github.com/HitoriBocchiOVO/photo-recall)（SpringBoot 3.3 / JDK 21，默认 `127.0.0.1:8096`），两仓平级放置：

```
IdeaProjects/
├─ photo-recall/        ← 后端
└─ photo-recall-web/    ← 本仓（前端）
```

| 目录 | 是什么 | 端口 |
|---|---|---|
| `prototype/` | 纯静态 H5 原型（视觉与交互定稿用，改一次 10 秒） | 5177 |
| `src/` | **uni-app 工程源码**（一套代码出 Android + H5） | 5180（dev:h5） |

## 跑起来

```bash
# 1) 静态原型（看设计，最快）
cd prototype && python -m http.server 5177 --bind 127.0.0.1
# http://127.0.0.1:5177/       ← 加 #empty 看空态

# 2) uni-app H5 开发
npm run dev:h5        # http://127.0.0.1:5180/#/pages/memory/index
npm run build:h5      # 产物 dist/build/h5
npm run build:app     # 出 App 资源，再用 HBuilderX 云打包/本地打包
```

> 依赖必须从**官方源**装：`npm install --registry=https://registry.npmjs.org`
> npmmirror 上 `@dcloudio/uni-h5-vite@3.0.0-5030920261208003` 缺失，用镜像会 `ETARGET` 直接失败。

## 页面

| 页面 | 路径 | 说明 |
|---|---|---|
| 那年今日 | `src/pages/memory/index.vue` | 横滑大卡 + 指示点 + 同一天缩略 + 大图浮层 |
| 时间线 | `src/pages/timeline/index.vue` | 年份大字 + 三列瀑布（dense）+ 导入入口 |
| 导入进度 | `src/pages/import/index.vue` | 进度环 + 四步条 + KPI 卡（把"不传原图"讲给用户） |

组件：`src/components/tab-bar.vue`（自定义两格导航，不用原生 tabBar）
设计 token：`src/uni.scss`（自动注入每个组件，色板/字阶/动效都在里面）
视觉与交互规范：[docs/design.md](docs/design.md)（色板、动效三档、交互红线、由设计反推的接口约束）
假数据：`src/mock/memory.js`（接真接口后整文件删除，**不要带进业务代码**）

## 已验（2026-12-10）

- `npm run dev:h5` 起在 5180，编译无报错
- 390×844 手机视口实测三页：标题胶片黄、86vw 大卡、指示点、底部两格导航、进度环弧形、KPI 三卡、瀑布网格无空洞
- 校验方式：`~/tmp/uni-frame.html`（5178）用 390×844 iframe 包真构建，避免用桌面宽度误判

## 已知遗留

- `src/pages/index/index.vue` 是脚手架占位页，未在 `pages.json` 里，可直接删
- `manifest.json` 的 `appid` 为空：App 打包前要在 DCloud 申请后填入
- 相册扫描、pHash、上传均未接（原型期假数据），按 `04-PLAN` 阶段 0/1 推进
