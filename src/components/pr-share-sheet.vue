<template>
  <view class="sh">
    <!-- 分享浮层（z-index: 130，压在 pr-viewer(100) 与 pr-filter-sheet(120) 之上）。
         .sh 只是个零高的壳：子层都是 fixed，它自己不设 z-index，免得造出层叠上下文把 130 关在里面。 -->
    <view v-if="rendered" class="sh-layer" :class="{ on: active }" @touchmove.stop.prevent>
      <view class="sh-mask" />

      <view class="sh-panel" @tap.stop>
        <view class="sh-head">
          <text class="sh-title">分享这张</text>
          <view class="sh-close" @tap.stop="onClose">
            <view class="cx cx-a"></view>
            <view class="cx cx-b"></view>
          </view>
        </view>

        <!-- 预览 = 「保存卡片」要导出的同一张 canvas 产物（不是原照片缩略图） -->
        <view class="sh-body" v-if="previewUrl">
          <image class="sh-prev" :src="previewUrl" mode="aspectFit" />
        </view>

        <!-- 还在合成：排线占位（不是灰块） -->
        <view class="sh-body" v-else-if="imgLoading">
          <view class="sh-sk"></view>
        </view>

        <!-- 导出不出（canvas 被跨域污染 / 环境没有 canvas）时的**降级预览**：版式相同，
             只是这张图不能保存 —— 链接照旧可复制（SPEC §三-3） -->
        <view class="sh-body" v-else>
          <view class="sh-fb">
            <text class="sh-fb-legend">照片时间胶囊</text>
            <view class="sh-fb-win">
              <pr-image class="sh-fb-img" :src="photoSrc" :filter="cardCss" mode="aspectFit" :lazy="false" />
            </view>
            <text class="sh-fb-date" v-if="dateText">{{ dateText }}</text>
            <text class="sh-fb-city" v-if="cityText">{{ cityText }}</text>
            <text class="sh-fb-cap" v-if="captionText">{{ captionText }}</text>
            <view class="sh-fb-rule"></view>
            <text class="sh-fb-sign">PHOTO RECALL</text>
          </view>
        </view>

        <view class="sh-cap">
          <input
            class="sh-input"
            :value="caption"
            :maxlength="20"
            placeholder="留一句文案，最多 20 字"
            placeholder-class="sh-ph"
            @input="onCapInput"
          />
          <text class="sh-count">{{ capLen }}/20</text>
        </view>

        <view class="sh-acts">
          <view class="sh-btn" @tap="saveCard">
            <text class="sh-btn-t">保存卡片</text>
          </view>
          <view class="sh-btn sh-btn-ok" :class="{ busy: copying }" @tap="copyLink">
            <text class="sh-btn-t">{{ copying ? '生成中…' : '复制链接' }}</text>
          </view>
        </view>

        <text class="sh-note">链接 7 天内可看，随时能在「我的 → 我的分享」里撤销</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch, onUnmounted } from 'vue'
import PrImage from '@/components/pr-image.vue'
import { BASE_URL } from '@/config'
import { getToken, shareCreate, shareLinkOf } from '@/api'
import { filterCss } from '@/utils/filters'

/**
 * 分享浮层：合成分享卡片（1080×1440）+ 文案 + 保存 / 复制只读链接。
 *
 * <p>卡片用 DOM canvas（`document.createElement('canvas')`）合成 —— H5 与 App 的页面上下文
 * 都是 webview，`document` 都在；万一拿不到 `document`，就降级为「只有只读链接」并 toast 说明。</p>
 *
 * <p><b>风格烘焙</b>：`ctx.filter = filterCss(...)` 之后再 drawImage —— 与展示位同一条 css
 * （filters.js 是单一事实源，不为导出另写一套算法）；原片 / 缺省时 css 为空串，等于不套滤镜。
 * 极老 WebView 没有 `ctx.filter` 时忽略滤镜但不报错。</p>
 *
 * <p><b>跨域</b>：thumb 带 `?t=` 令牌；先试 `img.crossOrigin='anonymous'`，被 CORS 挡下来的话
 * 退回用 `uni.request` 取字节自建 blob（同源，canvas 不会被污染）→ 再退到不带 crossOrigin 的
 * 直连图（可能污掉 canvas：那就不给保存，toDataURL / toBlob 的失败全部 catch 住 → toast，
 * 复制链接照常可用）。</p>
 *
 * <p>预览与保存共用同一张 canvas 产物（toDataURL('image/png') / toBlob）。</p>
 */
const props = defineProps({
  show: { type: Boolean, default: false },
  /** 照片 id（POST /api/share 的 photoId） */
  photoId: { type: [Number, String], default: 0 },
  /** 缩略图地址：相对路径（/api/photo/{id}/thumb）或完整 url 均可，组件内自己补 ?t= 令牌 */
  photoUrl: { type: String, default: '' },
  /** 照片拍摄日 yyyy-MM-dd */
  day: { type: String, default: '' },
  city: { type: String, default: '' },
  filterId: { type: String, default: '' },
  filterVersion: { type: Number, default: null },
  filterStrength: { type: Number, default: 100 }
})
const emit = defineEmits(['close', 'done'])

/* ---------------- 卡片几何与配色（SPEC §0.1-12） ---------------- */
const CARD_W = 1080
const CARD_H = 1440
const M = 60                    // 左右留白
const BOX = { x: M, y: 120, w: 960, h: 900 }   // 照片窗口：960×900 内 aspect fit 居中
const C_BG = '#0c0e10'
const C_PRI = '#e3e6e4'
const C_SEC = '#8a8f8c'
const C_RULE = '#2d3337'
const SANS = "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', 'Microsoft YaHei', sans-serif"

const rendered = ref(false)
const active = ref(false)
/** 当前文案（初始 = 自动文案「{年} · {城市}」，无城市则「{年}」） */
const caption = ref('')
/** 卡片产物（dataUrl）；'' = 还没合成出来 / 导出不出（走降级预览） */
const previewUrl = ref('')
/** 正在加载照片 + 合成（排线占位用） */
const imgLoading = ref(false)
const copying = ref(false)

let imgEl = null            // 已加载好的图片（不放进响应式：大对象）
let canvasEl = null         // 已合成的 canvas（「保存卡片」直接导出它）
let taint = false           // canvas 被跨域污染（导出会失败）
let timers = []             // 过渡 / 防抖定时器
let blobUrls = []           // 自己建的 blob url，卸载时回收

/** 卡片里的照片风格 css：降级预览的 DOM 与烘焙进 canvas 的用同一条（只有一个 computed） */
const cardCss = computed(() =>
  filterCss(props.filterId, props.filterVersion, props.filterStrength)
)

/** 卡片里的照片地址：相对路径补 BASE_URL，缺令牌补 ?t=（<image> 与 canvas 都要带） */
const photoSrc = computed(() => {
  let raw = props.photoUrl || ''
  if (!raw && props.photoId) raw = `/api/photo/${props.photoId}/thumb`
  if (!raw) return ''
  const full = /^https?:\/\//i.test(raw) ? raw : BASE_URL + (raw.charAt(0) === '/' ? raw : '/' + raw)
  if (/[?&]t=/.test(full)) return full
  const token = getToken()
  if (!token) return full
  return full + (full.indexOf('?') >= 0 ? '&' : '?') + 't=' + encodeURIComponent(token)
})

const dayParts = computed(() => {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(props.day || ''))
  if (!m) return null
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }
})

/** 日期大字：`2018 年 2 月 10 日` */
const dateText = computed(() =>
  dayParts.value ? `${dayParts.value.y} 年 ${dayParts.value.m} 月 ${dayParts.value.d} 日` : ''
)

const cityText = computed(() => (props.city || '').trim())
const captionText = computed(() => (caption.value || '').trim())
/** 按码点数（emoji 算 1 个），与后端 caption 的口径一致 */
const capLen = computed(() => Array.from(caption.value || '').length)

/** 按**码点**截断到 20（与 `capLen`、后端 `codePointCount ≤ 20` 同一口径；emoji 不会被切成半个代理对） */
function clamp20(s) {
  return Array.from(String(s == null ? '' : s)).slice(0, 20).join('')
}

/** 自动文案：`{年} · {城市}`，没有城市就只留年份（同样钳 20 码点 —— 城市名可能很长） */
function autoCaption() {
  const y = dayParts.value ? String(dayParts.value.y) : ''
  const c = cityText.value
  const s = y && c ? `${y} · ${c}` : (y || c)
  return clamp20(s)
}

function toast(msg) {
  uni.showToast({ title: msg, icon: 'none' })
}

function setTimer(fn, ms) {
  const t = setTimeout(fn, ms)
  timers.push(t)
  return t
}

/* ---------------- 图片加载（跨域三级兜底） ---------------- */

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

async function loadCardImage() {
  const src = photoSrc.value
  if (!src) throw new Error('没有照片地址')
  try {
    return await loadImg(src, true)
  } catch (e) {
    // crossOrigin 被 CORS 挡下：先走「自己取字节」这条同源路（不污染 canvas）
    try {
      const blobUrl = await fetchBlobUrl(src)
      return await loadImg(blobUrl, false)
    } catch (e2) {
      // 最后退到直连（可能污染 canvas → 保存时降级 toast，不崩）
      return await loadImg(src, false)
    }
  }
}

/* ---------------- 合成 ---------------- */

/** 单行文本超宽就截断加省略号（文案 ≤20 字一般够用，城市可能偏长） */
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

function paintCard(ctx, img, cap) {
  // 底色（无圆角、无边框）
  ctx.fillStyle = C_BG
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'

  // 顶部 legend
  ctx.fillStyle = C_SEC
  ctx.font = `500 26px ${SANS}`
  trackedText(ctx, '照片时间胶囊', M, 86, 8)

  // 照片：按原比例缩到 960×900 内居中（不裁切、不变形）
  const iw = img.naturalWidth || img.width || 1
  const ih = img.naturalHeight || img.height || 1
  const scale = Math.min(BOX.w / iw, BOX.h / ih)
  const dw = Math.max(1, Math.round(iw * scale))
  const dh = Math.max(1, Math.round(ih * scale))
  const dx = BOX.x + Math.round((BOX.w - dw) / 2)
  const dy = BOX.y + Math.round((BOX.h - dh) / 2)
  ctx.save()
  if (cardCss.value) {
    // 极老 WebView 没有 ctx.filter：赋不上也就不套滤镜，不报错
    try {
      ctx.filter = cardCss.value
    } catch (e) { /* 忽略滤镜 */ }
  }
  ctx.drawImage(img, dx, dy, dw, dh)
  ctx.restore()

  // 日期大字
  ctx.fillStyle = C_PRI
  ctx.font = `600 52px ${SANS}`
  if (dateText.value) ctx.fillText(fitText(ctx, dateText.value, BOX.w), M, 1100)

  let y = 1100
  // 城市（可空）
  if (cityText.value) {
    y += 72
    ctx.fillStyle = C_SEC
    ctx.font = `400 36px ${SANS}`
    ctx.fillText(fitText(ctx, cityText.value, BOX.w), M, y)
  }
  // 文案（可空）
  if (cap) {
    y += 64
    ctx.fillStyle = C_PRI
    ctx.font = `400 34px ${SANS}`
    ctx.fillText(fitText(ctx, cap, BOX.w), M, y)
  }

  // 底部细线 + 落款
  ctx.fillStyle = C_RULE
  ctx.fillRect(M, 1310, BOX.w, 2)
  ctx.fillStyle = C_SEC
  ctx.font = `500 26px ${SANS}`
  trackedText(ctx, 'PHOTO RECALL', M, 1372, 10)
}

/** 合成一次：预览用 dataUrl，保存直接导出同一张 canvas */
function compose() {
  if (typeof document === 'undefined') {
    previewUrl.value = ''
    return
  }
  if (!imgEl) return
  try {
    const canvas = document.createElement('canvas')
    canvas.width = CARD_W
    canvas.height = CARD_H
    const ctx = canvas.getContext && canvas.getContext('2d')
    if (!ctx) throw new Error('没有 canvas 上下文')
    paintCard(ctx, imgEl, captionText.value)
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
  } catch (e) {
    taint = true
    previewUrl.value = ''
    toast('这个环境合成不出卡片，链接照旧能发')
  }
}

/** 文案改了要重绘：防抖 150ms，别每个字符都同步合成 */
let debounceTimer = null
function scheduleCompose() {
  clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    compose()
  }, 150)
}

function onCapInput(e) {
  const v = (e && e.detail && e.detail.value) || ''
  // 按码点截，不按 UTF-16 码元 —— 否则 "a"+10×😀 会被切成半个代理对
  caption.value = clamp20(v)
  scheduleCompose()
}

/* ---------------- 打开 / 关闭 ---------------- */

watch(
  () => props.show,
  async (v) => {
    timers.forEach(clearTimeout)
    timers = []
    clearTimeout(debounceTimer)
    if (v) {
      // 每次打开都从自动文案开始（上一次手写的文案不带走）
      caption.value = autoCaption()
      previewUrl.value = ''
      imgEl = null
      canvasEl = null
      taint = false
      copying.value = false
      imgLoading.value = true
      rendered.value = true
      active.value = false
      setTimer(() => {
        active.value = true
      }, 30)

      if (typeof document === 'undefined') {
        // 没有 canvas 的环境：只给只读链接
        imgLoading.value = false
        toast('这个环境合成不出卡片，链接照旧能发')
        return
      }
      try {
        imgEl = await loadCardImage()
        compose()
      } catch (e) {
        previewUrl.value = ''
        taint = true
        toast('照片没加载出来，链接照旧能发')
      } finally {
        imgLoading.value = false
      }
    } else if (rendered.value) {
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

/* ---------------- 保存卡片 ---------------- */

function isApp() {
  // #ifdef APP-PLUS
  return true
  // #endif
  // #ifdef H5
  return typeof window !== 'undefined' && !!window.plus
  // #endif
  return false
}

function saveCard() {
  if (isApp()) {
    // App：不写原生相册，卡片以 <image> 显示，长按即可存图。
    // 但 canvas 被污染 / 合成失败时页面是降级 DOM 卡片，没有可长按保存的图 —— 不能给成功暗示。
    if (previewUrl.value) {
      toast('长按卡片图片保存到相册')
    } else {
      toast('这个环境导不出卡片，可以复制链接')
    }
    return
  }
  if (typeof document === 'undefined' || !canvasEl) {
    toast('这个环境导不出卡片，可以复制链接')
    return
  }
  if (taint) {
    toast('这个环境导不出卡片，可以复制链接')
    return
  }
  try {
    if (typeof canvasEl.toBlob === 'function') {
      canvasEl.toBlob((blob) => {
        if (!blob) {
          toast('导不出卡片，可以复制链接')
          return
        }
        downloadBlob(blob)
      }, 'image/png')
      return
    }
    // 极老环境没有 toBlob：退到 dataUrl 直下
    downloadUrl(canvasEl.toDataURL('image/png'))
  } catch (e) {
    toast('导不出卡片，可以复制链接')
  }
}

function fileName() {
  return 'photo-recall-' + (props.day || 'card') + '.png'
}

function downloadBlob(blob) {
  try {
    const url = URL.createObjectURL(blob)
    downloadUrl(url)
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  } catch (e) {
    toast('导不出卡片，可以复制链接')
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
    toast('卡片已保存')
  } catch (e) {
    toast('导不出卡片，可以复制链接')
  }
}

/* ---------------- 复制只读链接 ---------------- */

async function copyLink() {
  if (copying.value) return
  if (!props.photoId) {
    toast('这张照片还没就位')
    return
  }
  copying.value = true
  try {
    // 用当前输入值 trim（空 → null，后端按码点 ≤20 校验）
    const res = await shareCreate(props.photoId, caption.value)
    const key = res && res.key
    if (!key) throw new Error('没拿到链接')
    const link = shareLinkOf(key)
    uni.setClipboardData({
      data: link,
      success() {
        toast('链接已复制，7 天内可看')
      },
      fail() {
        toast('复制失败，请重试')
      }
    })
    emit('done', { key })
  } catch (e) {
    // 失败只 toast 后端 msg，不复制
    toast((e && e.message) || '生成链接失败')
  } finally {
    copying.value = false
  }
}

onUnmounted(() => {
  timers.forEach(clearTimeout)
  clearTimeout(debounceTimer)
  for (const u of blobUrls) {
    try {
      URL.revokeObjectURL(u)
    } catch (e) { /* 忽略 */ }
  }
  blobUrls = []
})
</script>

<style scoped lang="scss">
/* 壳：零高、不设 z-index（子层自己 fixed + 130） */
.sh {
  position: static;
}

.sh-layer {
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

/* 遮罩：Z0。故意不挂 @tap —— 点外面不关，手写的文案不会丢 */
.sh-mask {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  background-color: $z0;
  opacity: 0;
  transition: opacity 260ms $ease-out;
}

.sh-layer.on .sh-mask {
  opacity: 0.72;
}

/* 底部浮层：暗纸一张，顶边一道 Z4 细线；阴影是「离开页面」的层级 */
.sh-panel {
  position: relative;
  max-height: 92vh;
  box-sizing: border-box;
  overflow-y: auto;
  padding: 16px $gutter 22px;
  background-color: $z2;
  border-top: 1px solid $z4;
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.55);
  transform: translateY(100%);
  transition: transform 320ms $ease-settle;
}

.sh-layer.on .sh-panel {
  transform: none;
}

.sh-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.sh-title {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 17px;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z10;
}

/* 右上关闭：方纸片 + 两笔画 ×（与 pr-viewer / 各二级页同一个做法） */
.sh-close {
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

/* ---------------- 预览 ---------------- */
.sh-body {
  display: flex;
  justify-content: center;
  padding: 14px 0 4px;
}

.sh-prev {
  width: 208px;
  height: 277px;   /* 1080×1440 正好 3:4，aspectFit 铺满不留边 */
  display: block;
  background-color: $z1;
  box-shadow: inset 0 0 0 1px $z4;
}

/* 合成中：排线占位（与预览同尺寸，卡片位置不跳） */
.sh-sk {
  width: 208px;
  height: 277px;
  @include hatch-skeleton;
}

/* 降级预览：版式与卡片一致（深色竖版、0px 圆角） */
.sh-fb {
  width: 208px;
  box-sizing: border-box;
  padding: 12px 11px 13px;
  background-color: $z1;
  box-shadow: inset 0 0 0 1px $z4;
}

.sh-fb-legend {
  display: block;
  @include legend;
  font-size: 8px;
  letter-spacing: 0.14em;
  color: $z7;
}

.sh-fb-win {
  margin-top: 8px;
  width: 100%;
  aspect-ratio: 960 / 900;
  background-color: $z3;
}

.sh-fb-img {
  width: 100%;
  height: 100%;
}

.sh-fb-date {
  display: block;
  margin-top: 10px;
  font-size: 14px;
  font-weight: 600;
  color: $z9;
}

.sh-fb-city {
  display: block;
  margin-top: 5px;
  font-size: 10px;
  color: $z7;
}

.sh-fb-cap {
  display: block;
  margin-top: 5px;
  font-size: 10px;
  color: $z9;
}

.sh-fb-rule {
  height: 1px;
  margin-top: 12px;
  background-color: $z4;
}

.sh-fb-sign {
  display: block;
  margin-top: 8px;
  @include legend;
  font-size: 8px;
  letter-spacing: 0.14em;
  color: $z7;
}

/* ---------------- 文案输入 ---------------- */
.sh-cap {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  padding: 0 12px;
  background-color: $z1;
  box-shadow: inset 0 0 0 1px $z4;
}

.sh-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 44px;
  font-size: 14px;
  color: $z10;
  background-color: transparent;
}

.sh-ph {
  color: $z6;
  font-size: 13px;
}

.sh-count {
  flex: 0 0 auto;
  @include quantity;
  font-size: 11px;
  color: $z7;
}

/* ---------------- 两个动作 ---------------- */
.sh-acts {
  display: flex;
  gap: 10px;
  margin-top: 14px;
}

.sh-btn {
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

/* 一屏只留一个洋红：主按钮「复制链接」 */
.sh-btn-ok {
  background-color: $mag;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);
}

.sh-btn-t {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z10;
}

.sh-note {
  display: block;
  margin-top: 10px;
  font-size: 11.5px;
  line-height: 1.6;
  color: $z7;
}

@include reduce-motion {
  .sh-mask,
  .sh-panel {
    transition-duration: 1ms;
  }
}
</style>
