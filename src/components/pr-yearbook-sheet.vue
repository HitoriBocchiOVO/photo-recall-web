<template>
  <view class="yb">
    <!-- 年度印样预览浮层（z-index: 130，与 pr-share-sheet 同一层）。
         .yb 只是个零高的壳：子层都是 fixed，它自己不设 z-index，免得造出层叠上下文把 130 关在里面。 -->
    <view v-if="rendered" class="yb-layer" :class="{ on: active }">
      <!-- 遮罩只吃 touchmove（挡住底层页面的滚动）；不吃 @tap，也不会挡住预览图的长按 -->
      <view class="yb-mask" @touchmove.stop.prevent />

      <view class="yb-panel" @tap.stop>
        <view class="yb-head">
          <text class="yb-title">{{ title }}</text>
          <view class="yb-close" @tap.stop="onClose">
            <view class="cx cx-a"></view>
            <view class="cx cx-b"></view>
          </view>
        </view>

        <!-- 预览与保存共用同一张 canvas 产物（1080×1920 长图） -->
        <view class="yb-body">
          <image v-if="previewUrl" class="yb-prev" :src="previewUrl" mode="aspectFit" />
          <!-- 还在合成：排线占位（不是灰块，也不出「正在加载」文字） -->
          <view v-else-if="generating" class="yb-sk"></view>
          <!-- 导出不出（canvas 被跨域污染 / 环境没有 canvas）：不假装成功，明确说这句 -->
          <view v-else class="yb-fb">
            <text class="yb-fb-t">这个环境导不出印样</text>
          </view>
        </view>

        <view class="yb-acts">
          <view class="yb-btn" @tap.stop="onClose">
            <text class="yb-btn-t">关闭</text>
          </view>
          <view class="yb-btn yb-btn-ok" :class="{ busy: !previewUrl }" @tap.stop="saveSheet">
            <text class="yb-btn-t">保存</text>
          </view>
        </view>

        <text class="yb-note">{{ note }}</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch, onUnmounted } from 'vue'
import { getToken } from '@/api'

/**
 * 年度印样浮层：把一年的 12 个月合成一张 1080×1920 的深色长图（接触印相）+ 保存。
 *
 * <p><b>取图 / 烘焙 / 兜底全部照 pr-share-sheet.vue 的既有手法</b>（不另写一套）：
 * ① `crossOrigin='anonymous'` → ② `uni.request` 取字节自建 blob（同源，不污染 canvas）
 * → ③ 不带 crossOrigin 直连（可能污 canvas）。`toDataURL` / `toBlob` 的失败一律 catch → toast，
 * 绝不假装成功。</p>
 *
 * <p><b>风格烘焙</b>：每张封面用 `ctx.filter = filterCss(...)` 再 drawImage —— 与展示位同一条 css
 * （utils/filters.js 是单一事实源，不为导出另写一套算法）；环境没有 `ctx.filter` 时忽略滤镜不报错。</p>
 *
 * <p>单张封面加载失败 → 该格画空占位，不阻断整体；整体超过 8s 或 0 张成功 → toast
 * 「生成失败，请重试」并关掉浮层。</p>
 *
 * <p>保存：H5 = 下载 PNG（`photo-recall-yearbook-{year}.png`，走 toBlob / toDataURL）；
 * App（有 plus）= 不写原生相册，提示「长按图片保存到相册」（预览里的图可长按）。</p>
 */
const props = defineProps({
  show: { type: Boolean, default: false },
  /** 年份（payload 里没有 year 时兜底显示） */
  year: { type: [Number, String], default: '' },
  /**
   * 页面传进来的印样数据：
   * `{ year, photoCount, dayCount, cityCount, cities:[{label,count}],
   *    covers:[{month, count, url, filterCss}] }`
   */
  payload: { type: Object, default: null }
})
const emit = defineEmits(['close'])

/* ---------------- 长图几何与配色（SPEC §0.1-7） ---------------- */
const W = 1080
const H = 1920
const M = 60                       // 左右留白
const CW = W - M * 2               // 版心宽 960
const CELL = 292                   // 印样格：方形
const CAP_H = 52                   // 格内信息条（月份号 + 张数）
const PHOTO_H = CELL - CAP_H       // 照片区（aspect fit 居中，不裁切不变形）
const GAP = 20
const GRID_X = M + Math.round((CW - (CELL * 3 + GAP * 2)) / 2)
const GRID_TOP = 452
const CITY_Y = 1740                // 城市 Top3 一行（有才画）
const RULE_Y = 1768                // 底部细横线
const SIGN_Y = 1826                // 落款

const C_BG = '#0c0e10'
const C_PRI = '#e3e6e4'
const C_SEC = '#8a8f8c'
const C_RULE = '#2d3337'
const C_CELL = '#141719'
const SANS = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', sans-serif"
const MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"

/** 整体合成上限：超过就按失败处理（SPEC §0.1-7） */
const GEN_TIMEOUT = 8000

const rendered = ref(false)
const active = ref(false)
/** 正在加载 12 张封面 + 合成（排线占位用） */
const generating = ref(false)
/** 长图产物（dataUrl）；'' = 还没合成出来 / 导出不出 */
const previewUrl = ref('')

let canvasEl = null      // 已合成的 canvas（「保存」直接导出它）
let taint = false        // canvas 被跨域污染（导出会失败）
let timers = []          // 过渡定时器
let blobUrls = []        // 自己建的 blob url：每轮打开浮层前回收一次，卸载时再兜底
let genSeq = 0           // 生成序号：关掉再来能作废上一次还在跑的合成

const payloadYear = computed(() => {
  const p = props.payload || {}
  return String(p.year || props.year || '')
})

const title = computed(() => (payloadYear.value ? `${payloadYear.value} 印样` : '年度印样'))

/** 浮层底部的一句说明：H5 说清文件名，App 说清「长按保存」 */
const note = computed(() => {
  if (isApp()) return '长按预览图可以保存到相册'
  return payloadYear.value
    ? `保存为 photo-recall-yearbook-${payloadYear.value}.png`
    : '保存为一张 PNG 长图'
})

function toast(msg) {
  uni.showToast({ title: msg, icon: 'none' })
}

function setTimer(fn, ms) {
  const t = setTimeout(fn, ms)
  timers.push(t)
  return t
}

function clearTimers() {
  timers.forEach(clearTimeout)
  timers = []
}

/** 回收自己建的 blob url（同一页面反复开关浮层不累积；onUnmounted 也复用这一份） */
function revokeBlobs() {
  for (const u of blobUrls) {
    try {
      URL.revokeObjectURL(u)
    } catch (e) { /* 忽略 */ }
  }
  blobUrls = []
}

/* ---------------- 图片加载（与 pr-share-sheet 同一套三级兜底） ---------------- */

function loadImg(src, cors) {
  return new Promise((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('当前环境没有 Image'))
      return
    }
    const img = new Image()
    if (cors) img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片加载失败'))
    img.src = src
  })
}

/** 用 uni.request 取字节自建 blob url（同源，canvas 不会被污染）—— 令牌走请求头 */
function fetchBlobUrl(src) {
  return new Promise((resolve, reject) => {
    const token = getToken()
    uni.request({
      url: src,
      method: 'GET',
      responseType: 'arraybuffer',
      header: token ? { Authorization: 'Bearer ' + token } : {},
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300 && res.data) {
          try {
            const blob = new Blob([res.data], { type: 'image/jpeg' })
            const url = URL.createObjectURL(blob)
            blobUrls.push(url)
            resolve(url)
          } catch (e) {
            reject(new Error('图片解码失败'))
          }
        } else {
          reject(new Error('图片读取失败'))
        }
      },
      fail() {
        reject(new Error('图片读取失败'))
      }
    })
  })
}

/**
 * 取一张封面：三级兜底同分享卡；单张失败返回 null（该格画空占位，不阻断整体）。
 * @returns {Promise<HTMLImageElement|null>}
 */
async function loadCover(url) {
  if (!url) return null
  try {
    return await loadImg(url, true)
  } catch (e) {
    // crossOrigin 被 CORS 挡下：先走「自己取字节」这条同源路（不污染 canvas）
    try {
      const blobUrl = await fetchBlobUrl(url)
      return await loadImg(blobUrl, false)
    } catch (e2) {
      // 最后退到直连（可能污染 canvas → 保存时 toast，不崩）
      try {
        return await loadImg(url, false)
      } catch (e3) {
        return null
      }
    }
  }
}

/** 整体超时：超了就 reject（调用方按「生成失败」处理） */
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    let done = false
    const t = setTimeout(() => {
      if (done) return
      done = true
      reject(new Error('生成失败，请重试'))
    }, ms)
    timers.push(t)
    promise.then(
      (v) => {
        if (done) return
        done = true
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        if (done) return
        done = true
        clearTimeout(t)
        reject(e)
      }
    )
  })
}

/* ---------------- 合成 ---------------- */

/** 单行文本超宽就截断加省略号 */
function fitText(ctx, text, maxWidth) {
  const s = String(text || '')
  if (ctx.measureText(s).width <= maxWidth) return s
  const chars = Array.from(s)
  while (chars.length > 1) {
    chars.pop()
    const cur = chars.join('') + '…'
    if (ctx.measureText(cur).width <= maxWidth) return cur
  }
  return chars.join('')
}

/** 带字距的单行文字（legend / 落款用）：逐字画，老环境没有 letterSpacing 也能成立 */
function trackedText(ctx, text, x, y, tracking) {
  let cx = x
  for (const ch of Array.from(String(text || ''))) {
    ctx.fillText(ch, cx, y)
    cx += ctx.measureText(ch).width + tracking
  }
}

/** 记录条：`86 张 · 41 天 · 6 个地方` */
function recordLine(p) {
  const n = (v) => Number(v) || 0
  return `${n(p.photoCount)} 张 · ${n(p.dayCount)} 天 · ${n(p.cityCount)} 个地方`
}

/** 一格印样：方形格 + 照片 aspect fit 居中（不裁切不变形）+ 格内月份号 / 张数 */
function paintCell(ctx, x, y, month, cover, img) {
  const monthLabel = month < 10 ? '0' + month : String(month)
  const count = cover ? Number(cover.count) || 0 : 0

  // 格底
  ctx.fillStyle = C_CELL
  ctx.fillRect(x, y, CELL, CELL)

  if (img) {
    const iw = img.naturalWidth || img.width || 1
    const ih = img.naturalHeight || img.height || 1
    const scale = Math.min(CELL / iw, PHOTO_H / ih)
    const dw = Math.max(1, Math.round(iw * scale))
    const dh = Math.max(1, Math.round(ih * scale))
    const dx = x + Math.round((CELL - dw) / 2)
    const dy = y + Math.round((PHOTO_H - dh) / 2)
    ctx.save()
    const css = (cover && cover.filterCss) || ''
    if (css) {
      // 极老 WebView 没有 ctx.filter：赋不上也就不套滤镜，不报错
      try {
        ctx.filter = css
      } catch (e) { /* 忽略滤镜 */ }
    }
    ctx.drawImage(img, dx, dy, dw, dh)
    ctx.restore()
  } else {
    // 空月 / 封面没加载出来：虚线空占位，不隐藏这一格
    ctx.save()
    ctx.strokeStyle = C_RULE
    ctx.lineWidth = 2
    try {
      ctx.setLineDash([8, 8])
    } catch (e) { /* 老环境没有 setLineDash */ }
    ctx.strokeRect(x + 1, y + 1, CELL - 2, CELL - 2)
    ctx.restore()
  }

  // 格内信息：月份号（左）+ 张数 / —（右）
  ctx.textAlign = 'left'
  ctx.fillStyle = img ? C_PRI : C_SEC
  ctx.font = `600 26px ${MONO}`
  ctx.fillText(monthLabel, x + 14, y + CELL - 19)
  ctx.textAlign = 'right'
  ctx.fillStyle = C_SEC
  ctx.font = `400 24px ${MONO}`
  ctx.fillText(count > 0 ? `${count} 张` : '—', x + CELL - 14, y + CELL - 19)
  ctx.textAlign = 'left'
}

function paint(ctx, p, imgs) {
  const year = payloadYear.value

  // 底色
  ctx.fillStyle = C_BG
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'

  // 1. 顶部小字 legend
  ctx.fillStyle = C_SEC
  ctx.font = `500 26px ${SANS}`
  trackedText(ctx, '照片时间胶囊', M, 104, 8)

  // 2. 大年份
  ctx.fillStyle = C_PRI
  ctx.font = `700 132px ${MONO}`
  ctx.fillText(fitText(ctx, year || '—', CW), M - 6, 268)

  // 3. 小字 legend
  ctx.fillStyle = C_SEC
  ctx.font = `500 24px ${SANS}`
  trackedText(ctx, '年度印样 · ANNUAL CONTACT SHEET', M, 336, 5)

  // 4. 记录条
  ctx.fillStyle = C_PRI
  ctx.font = `500 32px ${SANS}`
  ctx.fillText(fitText(ctx, recordLine(p), CW), M, 400)

  // 细线
  ctx.fillStyle = C_RULE
  ctx.fillRect(M, 424, CW, 2)

  // 5. 12 格 3×4 接触印相（恒 12 格，01–12 都在）
  const covers = Array.isArray(p.covers) ? p.covers : []
  for (let i = 0; i < 12; i++) {
    const col = i % 3
    const row = Math.floor(i / 3)
    const x = GRID_X + col * (CELL + GAP)
    const y = GRID_TOP + row * (CELL + GAP)
    paintCell(ctx, x, y, i + 1, covers[i] || null, imgs[i] || null)
  }

  // 6. 城市 Top3 一行（有才画）
  const cities = Array.isArray(p.cities) ? p.cities.filter((c) => c && c.label) : []
  if (cities.length) {
    const line = cities.map((c) => `${c.label} ${Number(c.count) || 0} 张`).join('   ')
    ctx.fillStyle = C_SEC
    ctx.font = `400 26px ${SANS}`
    ctx.fillText(fitText(ctx, line, CW), M, CITY_Y)
  }

  // 7. 底部细横线 + 落款
  ctx.fillStyle = C_RULE
  ctx.fillRect(M, RULE_Y, CW, 2)
  ctx.fillStyle = C_SEC
  ctx.font = `500 26px ${SANS}`
  trackedText(ctx, 'PHOTO RECALL', M, SIGN_Y, 10)
}

/** 合成一次：预览用 dataUrl，保存直接导出同一张 canvas */
function compose(imgs) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext && canvas.getContext('2d')
  if (!ctx) throw new Error('生成失败，请重试')
  paint(ctx, props.payload || {}, imgs)
  canvasEl = canvas
  taint = false
  let url = ''
  try {
    url = canvas.toDataURL('image/png')
  } catch (e) {
    // 图片是跨域直连进来的 → canvas 被污染，导不出来
    taint = true
    url = ''
  }
  previewUrl.value = url
  if (taint) toast('这个环境导不出印样')
}

/**
 * 生成整张长图：12 张封面并行取图（各自三级兜底）→ 合成为一张 canvas。
 * 8s 上限（GEN_TIMEOUT）把「取图 + 合成」整条链一起包住（SPEC §0.1-7 的整体上限）；
 * compose() 本身是同步的（毫秒级），超时之后即便取图才回来也不再落到合成里。
 * 整体超过 8s 或一张都没成功 → 抛错（调用方 toast + 关浮层）。
 */
async function generate() {
  if (typeof document === 'undefined') throw new Error('生成失败，请重试')
  const p = props.payload || null
  if (!p) throw new Error('生成失败，请重试')
  const covers = Array.isArray(p.covers) ? p.covers : []
  let timedOut = false
  const work = Promise.all(covers.map((c) => loadCover((c && c.url) || ''))).then((imgs) => {
    if (timedOut) return
    const ok = imgs.filter(Boolean).length
    if (!ok) throw new Error('生成失败，请重试')
    compose(imgs)
  })
  await withTimeout(work, GEN_TIMEOUT).catch((e) => {
    timedOut = true
    throw e
  })
}

function resetState() {
  // 重新打开浮层 / 重新生成之前先把上一轮的 blob url 回收，否则同一页面反复开关会累积未回收的 blob
  revokeBlobs()
  previewUrl.value = ''
  canvasEl = null
  taint = false
  generating.value = false
}

/* ---------------- 打开 / 关闭 ---------------- */

watch(
  () => props.show,
  async (v) => {
    clearTimers()
    if (v) {
      const seq = ++genSeq
      resetState()
      generating.value = true
      rendered.value = true
      active.value = false
      setTimer(() => {
        active.value = true
      }, 30)
      try {
        await generate()
      } catch (e) {
        if (seq !== genSeq) return
        generating.value = false
        toast((e && e.message) || '生成失败，请重试')
        // 生成失败：不留在浮层里假装成功
        active.value = false
        setTimer(() => {
          rendered.value = false
        }, 260)
        emit('close')
        return
      }
      if (seq !== genSeq) return
      generating.value = false
    } else if (rendered.value) {
      genSeq++
      active.value = false
      setTimer(() => {
        rendered.value = false
      }, 260)
    }
  }
)

function onClose() {
  emit('close')
}

/* ---------------- 保存 ---------------- */

function isApp() {
  // #ifdef APP-PLUS
  return true
  // #endif
  // #ifdef H5
  return typeof window !== 'undefined' && !!window.plus
  // #endif
  return false
}

function fileName() {
  return 'photo-recall-yearbook-' + (payloadYear.value || 'sheet') + '.png'
}

function saveSheet() {
  if (generating.value) return
  if (isApp()) {
    // App：不写原生相册，长图以 <image> 显示，长按即可存图。
    if (previewUrl.value) toast('长按图片保存到相册')
    else toast('这个环境导不出印样')
    return
  }
  if (typeof document === 'undefined' || !canvasEl) {
    toast('这个环境导不出印样')
    return
  }
  if (taint) {
    toast('这个环境导不出印样')
    return
  }
  try {
    if (typeof canvasEl.toBlob === 'function') {
      canvasEl.toBlob((blob) => {
        if (!blob) {
          toast('导不出印样，请重试')
          return
        }
        downloadBlob(blob)
      }, 'image/png')
      return
    }
    // 极老环境没有 toBlob：退到 dataUrl 直下
    downloadUrl(canvasEl.toDataURL('image/png'))
  } catch (e) {
    toast('导不出印样，请重试')
  }
}

function downloadBlob(blob) {
  try {
    const url = URL.createObjectURL(blob)
    downloadUrl(url)
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  } catch (e) {
    toast('导不出印样，请重试')
  }
}

function downloadUrl(url) {
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = fileName()
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    toast('印样已保存')
  } catch (e) {
    toast('导不出印样，请重试')
  }
}

onUnmounted(() => {
  clearTimers()
  // 兜底：正常路径每轮打开浮层都会在 resetState 里回收，这里防「开着浮层就离开页面」
  revokeBlobs()
})
</script>

<style scoped lang="scss">
/* 壳：零高、不设 z-index（子层自己 fixed + 130） */
.yb {
  position: static;
}

.yb-layer {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 130;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

/* 遮罩：Z0 */
.yb-mask {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  background-color: $z0;
  opacity: 0;
  transition: opacity 260ms $ease-out;
}

.yb-layer.on .yb-mask {
  opacity: 0.72;
}

/* 底部浮层：暗纸一张，顶边一道 Z4 细线（与分享浮层同一层级） */
.yb-panel {
  position: relative;
  max-height: 92vh;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  padding: 16px $gutter 22px;
  background-color: $z2;
  border-top: 1px solid $z4;
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.55);
  transform: translateY(100%);
  transition: transform 320ms $ease-settle;
}

.yb-layer.on .yb-panel {
  transform: none;
}

.yb-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.yb-title {
  flex: 1 1 auto;
  min-width: 0;
  @include quantity;
  font-size: 17px;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z10;
}

/* 右上关闭：方纸片 + 两笔画 ×（与 pr-share-sheet / 各二级页同一个做法） */
.yb-close {
  flex: 0 0 auto;
  position: relative;
  width: 34px;
  height: 34px;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z5;
  @include press(0.94);
}

.cx {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 13px;
  height: 1.3px;
  background-color: $z9;
}

.cx-a {
  transform: translate(-50%, -50%) rotate(45deg);
}

.cx-b {
  transform: translate(-50%, -50%) rotate(-45deg);
}

/* ---------------- 预览（1080×1920 长图，可滚动） ---------------- */
.yb-body {
  flex: 1 1 auto;
  min-height: 0;
  margin-top: 12px;
  padding: 2px 0 4px;
  max-height: 54vh;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.yb-prev {
  display: block;
  width: 100%;
  max-width: 300px;
  margin: 0 auto;
  aspect-ratio: 9 / 16;
  background-color: $z1;
  box-shadow: inset 0 0 0 1px $z4;
}

/* 合成中：排线占位（与长图同尺寸，位置不跳） */
.yb-sk {
  width: 100%;
  max-width: 300px;
  margin: 0 auto;
  aspect-ratio: 9 / 16;
  @include hatch-skeleton;
}

/* 导出不出时的兜底块：说清这句，不假装成功 */
.yb-fb {
  width: 100%;
  max-width: 300px;
  margin: 0 auto;
  aspect-ratio: 9 / 16;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: $z3;
  @include crosshatch($z4, 6px);
  box-shadow: inset 0 0 0 1px $z4;
}

.yb-fb-t {
  padding: 6px 10px;
  background-color: $z9;
  font-size: 12px;
  letter-spacing: 0.04em;
  color: $ink;
}

/* ---------------- 两个动作 ---------------- */
.yb-acts {
  flex: 0 0 auto;
  display: flex;
  gap: 10px;
  margin-top: 14px;
}

.yb-btn {
  flex: 1 1 0;
  min-width: 0;
  min-height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z5;
  @include press(0.97);

  &.busy {
    opacity: 0.6;
  }
}

/* 一屏只留一个洋红：主按钮「保存」 */
.yb-btn-ok {
  background-color: $mag;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);
}

.yb-btn-t {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z10;
}

.yb-note {
  flex: 0 0 auto;
  display: block;
  margin-top: 10px;
  font-size: 11.5px;
  line-height: 1.6;
  color: $z7;
}

@include reduce-motion {
  .yb-mask,
  .yb-panel {
    transition-duration: 1ms;
  }
}
</style>
