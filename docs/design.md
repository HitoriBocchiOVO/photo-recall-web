---
name: photo-recall
description: 照片时间胶囊 —— 暗房曝光记录 / 印样记录（redesign r2）
colors:
  zone-0-field-deep: "#07080a"
  zone-1-field: "#0c0e10"
  zone-2-ink: "#141719"
  zone-3-raised: "#1d2124"
  zone-4-hairline: "#2d3337"
  zone-5-ink-dim: "#444c51"
  zone-6-disabled: "#5d666c"
  zone-7-text-mid: "#9099a0"
  zone-8: "#b9c0c4"
  zone-9-paper: "#e3e6e4"
  zone-10-bright: "#f7f8f7"
  magenta: "#d4006f"
  magenta-lit: "#ff3d9a"
  signal: "#ff6b5e"
  signal-on-paper: "#b3261a"
typography:
  display:
    fontFamily: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: "76px"
    fontWeight: 600
    lineHeight: 0.86
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: "40px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.03em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.7
    letterSpacing: "0em"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.14em"
spacing:
  hairline: "1px"
  grid-gap: "2px"
  print-margin: "4px"
  rail-gap: "12px"
  gutter: "16px"
  page-top: "30px"
rounded:
  none: "0px"
components:
  button-primary:
    backgroundColor: "{colors.magenta}"
    textColor: "{colors.zone-10-bright}"
    rounded: "{rounded.none}"
    padding: "0 18px"
    height: "44px"
  tab-bar:
    backgroundColor: "{colors.zone-1-field}"
    textColor: "{colors.zone-9-paper}"
    height: "64px"
  print-strip:
    backgroundColor: "{colors.zone-9-paper}"
    textColor: "{colors.zone-2-ink}"
    padding: "10px 6px 11px"
  film-cell:
    backgroundColor: "#0e1113"
    textColor: "{colors.zone-7-text-mid}"
---

# Design System: photo-recall（照片时间胶囊）

## Overview

**Creative North Star: “暗房里的印样记录”（The Darkroom Contact Sheet）**

photo-recall 是一张灯箱，不是一本相册。每一个界面都是一条暗房曝光记录：暗场里只有照片发光，每张照片都带着自己那条打格子的记录条。它拒绝胶片黄 + 暖橙的怀旧世界，也拒绝奶油底 + 衬线 + 朱红的默认模板，用「有刻度的、印出来的事实」来说回忆。

**r2 的加法（只加深世界，不换世界）：** 照片被放大到几乎贴边，成为屏幕上唯一的彩色；纸边收窄，记录条只留看得懂的三项（年 / 月日·地点 / 几年之前）；底片有了齿孔、帧号与显影槽；整屏叠一层本地 SVG 胶片颗粒；页角留一点安全灯的暗红光晕（≤ 8.5% 透明度，只做氛围）。文案全部回到中文口语：删掉「距今 −1 2/3」这类只有作者能解析的数字，也删掉重复的计数与页码。

**Key Characteristics:**

- 十一级中性 zone ramp（Z0–Z10）是唯一的明暗体系；纸上（Z9）与暗场（Z0/Z1）互为底与图。
- 颜色只做两件事：二向色洋红 = 选中 / 行动；信号红 = 删除。
- 每个部件内部是方角（0px 圆角），用 1px 的 Z4 细线分区，不用阴影堆层级。
- 所有数字都是等宽 tabular 数字（年份、张数、百分比、帧号）。
- 照片的显影、记录条的「写出来」、底片的落纸是这套世界仅有的三组动效语法；prefers-reduced-motion 下保留状态与反馈、去掉位移。

## Colors

一套背光中性灰阶 + 一个过滤色。没有第二种强调色。

### Primary

- **Dichroic Magenta** (`#d4006f`): 唯一的 action / 选中色。用在「导入照片」「选择照片」这类唯一主动作、当前步骤的底片格、当前帧号框、tab 顶上的刻度线。
- **Magenta Lit** (`#ff3d9a`): 同一色相在暗底上的文字 / 细线版本，用于当前步骤的描边、聚焦环（`:focus-visible`）、洋红文字。

### Tertiary

- **Signal Red** (`#ff6b5e`): 只给「删除这张照片」与错误提示，暗底。
- **Signal Red on Paper** (`#b3261a`): 同一语义在纸面（Z9）上的版本（例如导入页 KPI 的「省下」）。

### Neutral（Zone Ramp）

| token | 值 | 用途 |
|---|---|---|
| `$z0` | `#07080a` | 最深：回忆页（灯箱）的底、大图查看器遮罩 |
| `$z1` | `#0c0e10` | 场：首页 / 时间线 / 我的 / 导入 的页面底 |
| `$z2` | `#141719` | 纸上的墨色 / toast 底 |
| `$z3` | `#1d2124` | 暗面上的抬升面、照片未加载时的底 |
| `$z4` | `#2d3337` | 暗面上的 1px 细线、底片齿孔的轮廓 |
| `$z5` | `#444c51` | 纸上次级墨色、虚线框、不可点区域的边 |
| `$z6` | `#5d666c` | 只给不可用 / 被压住的元素（不做正文） |
| `$z7` | `#9099a0` | 暗面上的次级文字（说明、legend、地址） |
| `$z8` | `#b9c0c4` | 暗面上的中间调（少量） |
| `$z9` | `#e3e6e4` | 硫酸纸（vellum）：印相纸边、记录条纸面、主文字 |
| `$z10` | `#f7f8f7` | 最亮：标题、大数字、按下的反馈文字 |

### Named Rules

**The One Filter Rule.** 洋红永远只出现在「被选中的那张」或「做选择的那个动作」上；一屏里它是少数派。选中的底片格、当前帧号、唯一的主按钮 —— 三者同屏时也只有它们该是洋红。

**The Paper Is The Only White Rule.** 亮面只属于纸（Z9）与纸上的墨（Z2）；暗场里不允许出现纯白块。照片的亮部是屏幕里唯一允许的彩色。

**The Safe Light Is Atmosphere Rule.** 安全灯（`rgba(255, 84, 56, 0.085)`）只能是一个角落的小光晕（最大约 380–560px 高），不铺满、不染色照片、不与洋红抢注意力。

## Typography

**Display / Body / Label-Mono Fonts:** 系统字体，不加载任何网络字体。正文 `-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', sans-serif`；读数 `ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace`（开启 `font-variant-numeric: tabular-nums`）。

### Hierarchy

- **Display**（等宽 600，76px / 0.86 / -0.04em）：我的页的照片总数 —— 全站最大的一个数字。
- **Headline**（等宽 600，40px / 1 / -0.03em）：时间线的年份章节头；导入页百分比用 54px 同族。
- **Title**（中文 600，24–28px / 1.15–1.2 / -0.02em）：页面标题、回忆页的那一句。
- **Body**（中文 400，12.5–15px / 1.5–1.75）：句子、说明；正文最小 12px。
- **Label**（中文 500，11px / 1.4 / 0.14em，`@include legend`）：标记（legend），字号下限 11px —— detect 的 11px 地板全站遵守。
- **Quantity**（等宽 500–600，`@include quantity`）：年份、日期、张数、帧号、百分比、年份尺读数。

所有标题都不加 kicker / eyebrow；标题下面放的是读数或一句人话，不是分类标签。

## Layout

- 手机优先，390×844 为验收基线；页面左右留白 16px（`$gutter`），顶部留白 30px（`--safe` 由 status 区域自然撑开）。
- 一屏只放一个主角：首页 = 一张主印样（`50vh` 照片窗口，宽度 390−24−10=356px）；回忆页 = 88vw 的横滑印样；时间线 = 年份章节 + 印样/接触印相；我的 = 三个大数字；导入 = 显影槽底片。
- 时间线固定 `height: 100vh; overflow: hidden`，内部 `scroll-view.tl { flex: 1; min-height: 0 }` 自己滚（否则 scrolltolower 永不触发）。其余页面自然滚动，底部给 tab 栏留 96px。
- 间距节奏：细线 1px；接触印相格间 2px；纸边 4–5px；横滑卡间距 12px；区块之间 20–28px。
- 页面不用圆角（`$r: 0px`），不出现卡片套卡片。

## Elevation & Depth

**没有投影堆层级，只有两种深度：纸抬起来（纸面比暗场亮十级），以及光晕的暗示。**

- 纸面（`.print` / `.card` / `.kpi` / `.vf-rec`）用 Z9 + 1px 纸线（`rgba(20,23,25,.24)`）与暗场分开；纸面叠 `@include paper-fiber` 的极细纤维。
- 照片窗口（`.win`）内描 1px 纸线 + 底部 60px 的极轻暗角（`inset 0 -50px 60px -50px rgba(0,0,0,.4)`），让照片像真印出来的纸。
- 暗场区块之间只有 1px Z4 细线，不画盒子。
- 安全灯：`.page` 上的 `@include safelight()`（首页右上、回忆页中上、我的/导入右上），透明度 ≤ 0.085。
- 胶片颗粒：`App.vue` 里 `body::after` 一层固定 SVG `feTurbulence` 噪声（140px tile，去饱和，opacity 0.05；reduced-motion 下 0.035），纯本地 data URI，无外链。
- 阴影只在大图查看器和 modal 上出现（`0 14px 34px rgba(0,0,0,.55)` / `0 18px 44px rgba(0,0,0,.6)`），是「离开页面」的层级，不是装饰。

### 动效（Motion）

统一在 `src/uni.scss`，页面不另写时长。

| token / mixin | 值 | 用途 |
|---|---|---|
| `$t-fast` | 120ms | 按下反馈（`@include press($scale)`：scale 0.94–0.995） |
| `$t-base` | 240ms | 页面切换（`@include page-in`，只动 opacity） |
| `$t-slow` | 400ms | 遮罩 / 底部条淡入 |
| `$t-develop` | 640ms | 照片显影（`pr-image`：blur 18→0、saturate 0.6→1、brightness 0.82→1、scale 1.05→1） |
| `$ease-out` | `cubic-bezier(0.22, 0.61, 0.36, 1)` | 常规状态变化 |
| `$ease-settle` | `cubic-bezier(0.2, 1, 0.3, 1)` | 落纸（`@include settle($i)`，每档 40ms） |
| `$ease-pop` | `cubic-bezier(0.2, 1, 0.3, 1)` | 小元素轻按（0.94→1，无弹性回弹） |
| `@include wipe($i,$delay)` | 320ms `$ease-out` | 记录条从左向右被「写出来」 |
| `@include hatch-skeleton` | 1.8s linear 循环 | 未加载的排线占位（移动的排线 = 还在曝光） |

- 被编排的一刻是两个：照片显影之后记录条被写出来；大图从缩略图原位放大再缩回（FLIP，360ms `$ease-settle`）。
- 不动的属性：`width / height / top / left / margin`。
- `@include reduce-motion { … }` 覆盖所有页面：位移与动画去掉，透明度 / 颜色 / 状态反馈保留（显影退化为 200ms opacity，查看器瞬时到位但保留关闭按钮与底部条）。

## Shapes

- 所有容器 0px 圆角；没有胶囊、没有大圆角卡片。
- 印样 = 纸面矩形 + 4–5px 纸边（papers margin）+ 照片窗口 + 记录条。首页照片窗口 50vh，回忆页 56vh，时间线稀疏年份 232px 高（1 张）/ 3:4（2 张）。
- 接触印相 = 3 列等宽网格，2px 缝，`grid-auto-flow: dense`；每 5 张以上第 0 张占 2 行、第 6 张以上第 3 张占 2 列，规则固定不随机。
- 底片 = 一条 11–12px 高的齿孔带（`@include film-perf`，18px 节距方孔）+ 画格 + 一条边缘标记。
- 排线（`@include hatch` / `crosshatch`）是这世界的语法：单组排线 = 还在曝光，两组交叉 = 出错。
- 图标全部是手画的 SVG / CSS 笔画（1.4 描边、方头），不用字体字符或 emoji 当图标。

## Components

### Print（印样）— 首页 / 回忆页 / 时间线稀疏年份

纸面（Z9，纸纤维）内嵌照片窗口（`overflow: hidden`，1px 纸线，内暗角），底部一条记录条（Z9 纸面，Z2 墨）。首页记录条三项：年份（21px 等宽 600）、`月日 · 地点`（12.5px）、`N 年前`（11.5px 等宽）；回忆页只有年份 + 月日·地点（页码交给底片框）；时间线稀疏年份只有 `月日` + `地点`。照片 `pr-image` 负责显影（640ms）与排线占位。

### Filmstrip（很久没看了）— 首页

一条横向底片：上下齿孔带 + 画格（104×128）+ 每格下方帧号与年份（11px 等宽，Z7）。可横滑，点击任一格从该格位置 FLIP 放大。区块标题右侧是全页唯一去时间线的入口（「按年翻 ›」）。

### Frame Dots（底片框指示点）— 回忆页

一排 18×21 的细框，框里是帧号（11px 等宽）。当前帧是洋红底 + 最亮字；其余是 Z4 描边 + Z7 字；超过 12 帧自动换行。横滑吸附仍是 `scroll-snap-type: x mandatory` 挂在 `.rail :deep(.uni-scroll-view)`，缩进在 `.rail-inner`（`scroll-padding-left: 16px`）。

### Chapter（年份章节）— 时间线

`年份`（40px 等宽 600）+ 右侧卷标 `N 张 · N 年前`（12px 等宽 Z7）+ 1px Z4 细线。稀疏年份（1–2 张）画成大张印样；密排年份（≥3 张）画成 3 列接触印相。页头右上角是唯一的洋红按钮「导入照片」。

### Stat Ledger（曝光日志）— 我的

暗场上的三个数字：总数 76px、最早年份 30px、占用估算 30px，用 1px Z4 细线分隔；标签 11px Z7；说明 12px Z7。不再使用白底表格卡。入口行与 r1 相同（导入照片 / 全部时间线）；「还没做的」用 `未实现` 细框标注（11px Z7），不做红绿、不做待办清单。

### Developing Tank（显影槽）— 导入

一条带齿孔的底片就是四步条：四格 `01 扫描 / 02 去重 / 03 上传 / 04 完成`（每格 170px 高）。当前格：Z3 抬升面 + 洋红描边 + 底部 3px 洋红刻度；已走过的格：左上角一个 Z9 的勾；未到的格：Z4 描边。上方是 54px 百分比 + 11 格 zone 尺（`档位 n/11`），下方是三格纸面 KPI（本次上传 / 传原图约 / 省下）与底部主按钮「选择照片」（洋红，52px）。0% 时这套版面已经完整成立。

### Tab Bar（底部三格）

固定底部 64px，Z1 底 + 顶部 Z4 细线；当前 tab 顶部 28px 的洋红刻度（`transform: scaleX` 过渡 240ms），图标 22px（1.4 描边），标签 11px。切 tab 用 `uni.redirectTo`，当前路由用 `getCurrentPages()` 判断。

### Viewer（大图查看器）

Z0 全屏遮罩 + 中心一点安全灯光晕；舞台从缩略图 rect 做 `translate + scale(sx, sy)` 起步，`active` 时撤掉内联 style 由 `.on` 接管到 `transform: none`（360ms `$ease-settle`），关闭时挂回原位遮罩，380ms 后卸载。底部是纸面记录条（年份+日期 / 地点）+ 信号红「删除这张」；右上角是 Z9 纸片 ×。

### States

- 加载：排线占位（`hatch-skeleton`），不是灰块。
- 空态：空白印相（虚线框 + 中心十字），直接给「选照片 / 去导入照片」。
- 错误：`pr-error.vue` —— 交叉排线底片 + 「连不上服务器」+ 重试按钮。
- 图片失败：`pr-image` 内交叉排线 + 纸片「图片没加载出来」。

## Do's and Don'ts

### Do:

- **Do** 让照片做屏幕上唯一的彩色：主印样宽度占满（首页 356/390，回忆页 88vw），纸边收窄。
- **Do** 用 zone ramp 的 token（`$z0`–`$z10`）表达层级，用 1px `$z4` 细线与纸面（`$z9`）分区。
- **Do** 把洋红（`#d4006f` / `#ff3d9a`）留给选中与唯一主动作；一屏至少只放一个实心洋红按钮。
- **Do** 所有数字走 `@include quantity`（等宽 tabular），年份/张数/帧号/百分比口径写清楚（「1 年前」而不是「−1」）。
- **Do** 用 11px 作为标签字号下限、12px 作为正文下限；小字用 `$z7` 而不是 `$z6`。
- **Do** 用 `@include reduce-motion` 给每页一个降级路径：保留状态反馈，去掉位移与循环。
- **Do** 文案用中文口语、像熟人说话：「今天没拍，给你看 6月1日」「这已经是最后一张了」。

### Don't:

- **Don't** 回到旧世界的胶片黄 `#E8B96B` 与暖橙 `#FF7A45`；不要奶油底 + 衬线 + 朱红，不要近黑 + 霓虹。
- **Don't** 大面积铺安全灯红/琥珀光；它只是页角的一小块光晕（≤ 8.5% 透明度、≤ 560px 高）。
- **Don't** 外链字体 / CDN 图片；颗粒与图标都用本地 SVG data URI 或 CSS 笔画。
- **Don't** 用「距今 −1 2/3」「1/8」这类只有作者能解析或重复的页码；同一页里同一个数字只说一次。
- **Don't** 把照片装进圆角小卡片，或在暗场里放纯白大块 / 白底表格。
- **Don't** 用灰块占位；加载是排线，出错是交叉排线。
- **Don't** 用 bounce / elastic 缓动（`$ease-spring` 已在 r2 移除）；小元素的反馈也用 `$ease-settle`。
- **Don't** 在标题上方加 kicker / eyebrow、在页面上写 01/02/03 步骤号（时间线年份与底片帧号是有信息的序列，例外）。
- **Don't** 在 tab 栏上方留下被硬裁半截的标题；首屏只放完整的一个主角。
