<template>
  <view class="page">
    <view class="head">
      <view class="head-main">
        <view class="head-rule"></view>
        <view class="head-top">
          <text class="legend">{{ stateLabel }}</text>
          <text class="legend">{{ stepIdx + 1 }}/{{ stepLabels.length }}</text>
        </view>
        <text class="title">{{ title }}</text>
        <text class="sub">{{ sub }}</text>
      </view>
      <view class="close" @tap="back">
        <view class="x x-a"></view>
        <view class="x x-b"></view>
      </view>
    </view>

    <!-- 进度 = 曝光的档位：十一格 zone 尺，一档一档亮上来 -->
    <view class="gauge">
      <view class="gauge-row">
        <text class="gauge-num">{{ pctText }}</text>
        <text class="gauge-k">档位 {{ litStops }}/{{ ramp.length }}</text>
      </view>
      <view class="ramp">
        <view
          class="seg"
          :class="{ lit: i < litStops }"
          v-for="(c, i) in ramp"
          :key="'g' + i"
          :style="{ backgroundColor: c }"
        ></view>
      </view>
    </view>

    <text class="stat">{{ statText }}</text>

    <!-- 显影槽：一条底片上的四格 = 四步（扫描 / 去重 / 上传 / 完成）。
         0% 时它就在那儿 —— 空态也有东西可看，不是一大块空黑。 -->
    <view class="tank">
      <view class="perf"></view>
      <view class="tank-cells">
        <view
          class="tcell"
          :class="{ on: stepIdx === i, done: stepIdx > i }"
          v-for="(s, i) in stepLabels"
          :key="s"
        >
          <text class="tcell-no">{{ '0' + (i + 1) }}</text>
          <text class="tcell-t">{{ s }}</text>
          <view class="tcell-done" v-if="stepIdx > i">
            <view class="tick"></view>
          </view>
        </view>
      </view>
      <view class="perf"></view>
    </view>

    <!-- 省流量的读数：纸面上三格 -->
    <view class="kpi">
      <view class="kpi-cell">
        <text class="kpi-k">本次上传</text>
        <text class="kpi-v">{{ humanSize(uploadedBytes) }}</text>
      </view>
      <view class="kpi-cell">
        <text class="kpi-k">传原图约</text>
        <text class="kpi-v">{{ humanSize(uploadedBytes * 22) }}</text>
      </view>
      <view class="kpi-cell">
        <text class="kpi-k">省下</text>
        <text class="kpi-v hl">{{ savedPct }}</text>
      </view>
    </view>

    <text class="note">{{ noteText }}</text>
    <view class="primary-btn" :class="{ done: state === 'done' }" @tap="onPrimary">
      {{ primaryText }}
    </view>

    <view class="err" v-if="errorMsg">{{ errorMsg }}</view>
  </view>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue'
import { api, uploadOne, uploadAppImport, ensureDevice } from '@/api'
import { describeImage, shotDayOf } from '@/utils/image'
import { currentPlace, lastPlaceError } from '@/utils/location'

// App 端（service 层没有 DOM/canvas/File）走「原生压缩 → 服务端算哈希/去重」这条路；
// H5 端保持本地算哈希、先 check 再传（命中的一字节不传）。
// #ifdef APP-PLUS
const IS_APP = true
// #endif
// #ifndef APP-PLUS
const IS_APP = false
// #endif

/**
 * P4 导入：选图 → 本地算哈希/缩略图 → 服务端判定去重 → 只传缩略图。
 *
 * 状态机：idle → scan → check → upload → done | error
 * 关键取舍（都写进 UI 文案里，用户要知道发生了什么）：
 *  1. 命中的照片一个字节都不传（传原图要 4.2GB，我们只传 165MB）
 *  2. 屏幕可以关，但别关 App —— 不假装能后台驻留
 *
 * r2：中段那条空黑换成了"显影槽" —— 一条带齿孔的底片，四格就是四步，
 * 当前那格亮洋红、走过的打勾；0% 时也有明确的版面。
 */
const stepLabels = ['扫描', '去重', '上传', '完成']
const ramp = [
  '#07080a', '#0c0e10', '#141719', '#1d2124', '#2d3337', '#444c51',
  '#5d666c', '#9099a0', '#b9c0c4', '#e3e6e4', '#f7f8f7'
]

const state = ref('idle')
const stepIdx = ref(0)
const pct = ref(0)
const errorMsg = ref('')

const totalCount = ref(0)
const uniqueItems = ref([])
const uploadedCount = ref(0)
const uploadedBytes = ref(0)
const dupCount = ref(0)

const stateLabel = computed(() => {
  switch (state.value) {
    case 'scan': return '读取中'
    case 'check': return '判重中'
    case 'upload': return '上传中'
    case 'done': return '完成'
    case 'error': return '出错'
    default: return '待选'
  }
})

const title = computed(() => {
  switch (state.value) {
    case 'scan':
      return '正在读取本地照片'
    case 'check':
      return '正在去重'
    case 'upload':
      return '正在上传缩略图'
    case 'done':
      return '都就位了'
    case 'error':
      return '出了点问题'
    default:
      return '把照片导进来'
  }
})

const sub = computed(() => {
  switch (state.value) {
    case 'scan':
      return '只读元数据，不上传任何图片'
    case 'check':
      return '连拍、截图、压缩过的副本会被自动合并'
    case 'upload':
      return '只传缩略图，不传原图 —— 这是省流量的关键'
    case 'done':
      return '以后每天 20:00 给你看一张过去的今天'
    case 'error':
      return '已上传的照片不会重复计费，可直接重试'
    default:
      return '选几张照片，我们只存缩略图'
  }
})

const pctText = computed(() => Math.round(pct.value) + '%')
/** 十一档里亮到第几档 */
const litStops = computed(() => Math.round((pct.value / 100) * ramp.length))

const statText = computed(() => {
  switch (state.value) {
    case 'scan':
      return `已读取 ${Math.round((totalCount.value * pct.value) / 100)} / ${totalCount.value} 张`
    case 'check':
      return `共 ${totalCount.value} 张，正在判定是否已导入`
    case 'upload':
      return `待传 ${uniqueItems.value.length} 张 · 已完成 ${uploadedCount.value} 张`
    case 'done':
      return `${uploadedCount.value} 张已就位 · 跳过 ${dupCount.value} 张重复`
    case 'error':
      return errorMsg.value
    default:
      return '还没选照片 —— 选好之后，进度会一格一格亮上来'
  }
})

const noteText = computed(() =>
  state.value === 'done'
    ? '这些照片只在你自己的账号里，不会出现在任何公开位置'
    : '屏幕可以关掉，导入会在后台继续 —— 但别关掉 App'
)

const primaryText = computed(() => {
  if (state.value === 'done') return '去看那年今天'
  if (state.value === 'idle') return '选择照片'
  if (state.value === 'error') return '重新选择'
  return '放到后台继续'
})

const savedPct = computed(() => (uploadedBytes.value > 0 ? '≈95%' : '—'))

function humanSize(bytes) {
  if (!bytes) return '0 MB'
  const mb = bytes / 1024 / 1024
  return mb >= 1024 ? (mb / 1024).toFixed(1) + ' GB' : mb.toFixed(1) + ' MB'
}

/* ---------------- 主流程 ---------------- */

async function pickAndImport() {
  errorMsg.value = ''
  const picked = await chooseImages()
  if (!picked.length) return

  if (IS_APP) {
    await importOnApp(picked)
    return
  }

  // 和本地扫描并行：定位 + 逆地理拿「导入时所在省市」，拿不到就返回 ''（显示「未知地点」）
  const placePromise = currentPlace()

  totalCount.value = picked.length
  uniqueItems.value = []
  uploadedCount.value = 0
  uploadedBytes.value = 0
  dupCount.value = 0
  pct.value = 0

  // 1) 本地：解码 + 哈希 + 缩略图
  state.value = 'scan'
  stepIdx.value = 0
  const metas = []
  for (let i = 0; i < picked.length; i++) {
    try {
      metas.push(await describeImage(picked[i].file, picked[i].name))
    } catch (e) {
      console.warn('跳过一张：' + picked[i].name, e)
    }
    pct.value = ((i + 1) / picked.length) * 100
  }
  if (!metas.length) {
    state.value = 'error'
    errorMsg.value = '这些图片都没能读取，换几张试试'
    return
  }

  // 2) 服务端判定去重（只提交元数据）
  state.value = 'check'
  stepIdx.value = 1
  pct.value = 0
  const place = await placePromise
  let checkResp
  try {
    checkResp = await api.importCheck(
      metas.map((m) => ({
        fileHash: m.fileHash,
        pHash: m.pHash,
        shotTime: m.shotDay + ' 12:00:00',
        width: m.width,
        height: m.height,
        city: place
      }))
    )
  } catch (e) {
    state.value = 'error'
    errorMsg.value = e.message
    return
  }

  const newIdx = checkResp.results.filter((r) => r.verdict === 'NEW').map((r) => r.index)
  dupCount.value = checkResp.duplicates
  uniqueItems.value = newIdx.map((i) => metas[i])
  pct.value = 100

  if (!uniqueItems.value.length) {
    state.value = 'done'
    stepIdx.value = 3
    return
  }

  // 3) 逐张上传缩略图
  state.value = 'upload'
  stepIdx.value = 2
  pct.value = 0
  for (let i = 0; i < uniqueItems.value.length; i++) {
    const m = uniqueItems.value[i]
    const objUrl = URL.createObjectURL(m.thumbBlob)
    try {
      await uploadOne({
        filePath: objUrl,
        fileHash: m.fileHash,
        pHash: m.pHash,
        shotDay: m.shotDay,
        width: m.thumbWidth,
        height: m.thumbHeight,
        city: place
      })
      uploadedCount.value++
      uploadedBytes.value += m.byteSize
    } catch (e) {
      // 单张失败不打断整批：记录后继续，最后的 stat 会体现差异
      console.warn('上传失败：' + m.name, e.message)
    } finally {
      URL.revokeObjectURL(objUrl)
    }
    pct.value = ((i + 1) / uniqueItems.value.length) * 100
  }

  state.value = uploadedCount.value > 0 ? 'done' : 'error'
  if (state.value === 'error') {
    errorMsg.value = '一张都没传上去，检查后端是否在 8096 上'
  } else {
    stepIdx.value = 3
  }
}

/** 选图：H5 用 input[type=file]（uni.chooseImage 在 H5 同样可选多张）；App 端 res.tempFiles 里是 {path,size}。 */
function chooseImages() {
  return new Promise((resolve) => {
    uni.chooseImage({
      count: 20,
      sizeType: ['original'],
      sourceType: ['album'],
      success(res) {
        const files = res.tempFiles || []
        const list = files.map((f, i) => {
          const p = res.tempFilePaths[i] || (f && f.path) || ''
          return {
            file: f,
            path: p,
            name: (f.name || p || 'image').split('/').pop()
          }
        })
        resolve(list)
      },
      fail() {
        resolve([])
      }
    })
  })
}

/* ---------------- App 端导入（H5 的 describeImage 依赖 canvas/File，App 的 service 层不可用） ---------------- */

// 进导入页就先预热一次定位：这样权限弹窗在选图前处理掉，选完图直接拿缓存地点
onMounted(() => {
  currentPlace()
})

function getImageInfo(src) {
  return new Promise((resolve, reject) => {
    uni.getImageInfo({
      src,
      success: (res) => resolve({ width: res.width, height: res.height }),
      fail: (e) => reject(new Error((e && e.errMsg) || '读取图片信息失败'))
    })
  })
}

/** 用 HTML5+ 原生压缩出缩略图（长边 ≤1080、q80），返回本机绝对路径。 */
function compressToThumb(src, tw, th) {
  return new Promise((resolve, reject) => {
    // #ifdef APP-PLUS
    const dst = '_doc/pr-thumb-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'
    plus.zip.compressImage(
      { src, dst, overwrite: true, width: tw + 'px', height: th + 'px', quality: 80 },
      () => {
        try {
          resolve(plus.io.convertLocalFileSystemURL(dst))
        } catch (e) {
          resolve(dst)
        }
      },
      (err) => reject(new Error((err && err.message) || '图片压缩失败'))
    )
    // #endif
  })
}

function removeTempFile(path) {
  // #ifdef APP-PLUS
  try {
    plus.io.resolveLocalFileSystemURL(path, (entry) => entry.remove(), () => {})
  } catch (e) {
    // 删不掉就算了，不影响导入
  }
  // #endif
}

/**
 * App 端导入：选图 → plus.zip.compressImage 压成缩略图 → 上传 → 服务端算 SHA-256/感知哈希、去重、落库。
 * 重复的照片由服务端返回 DUP_EXACT / DUP_SIMILAR，前端照常计入「跳过重复」。
 */
async function importOnApp(picked) {
  const placePromise = currentPlace()
  totalCount.value = picked.length
  uniqueItems.value = []
  uploadedCount.value = 0
  uploadedBytes.value = 0
  dupCount.value = 0
  pct.value = 0

  // 1) 本地：原生压缩出缩略图
  state.value = 'scan'
  stepIdx.value = 0
  const items = []
  for (let i = 0; i < picked.length; i++) {
    const p = picked[i].path
    try {
      if (!p) throw new Error('没有拿到照片路径')
      const info = await getImageInfo(p)
      const scale = Math.min(1, 1080 / Math.max(info.width, info.height))
      const tw = Math.max(1, Math.round(info.width * scale))
      const th = Math.max(1, Math.round(info.height * scale))
      const thumbPath = await compressToThumb(p, tw, th)
      items.push({ thumbPath, width: info.width, height: info.height, name: picked[i].name })
    } catch (e) {
      console.warn('跳过一张：' + picked[i].name, e.message)
    }
    pct.value = ((i + 1) / picked.length) * 100
  }
  if (!items.length) {
    state.value = 'error'
    errorMsg.value = '这些图片都没能读取，换几张试试'
    return
  }

  // 2) 逐张上传缩略图 → 服务端算哈希/去重/落库
  state.value = 'upload'
  stepIdx.value = 2
  uniqueItems.value = items
  pct.value = 0
  const place = await placePromise
  try {
    await ensureDevice()
  } catch (e) {
    state.value = 'error'
    errorMsg.value = e.message
    return
  }
  const day = shotDayOf()
  const locErr = place ? '' : lastPlaceError()
  let lastErr = ''
  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    try {
      const resp = await uploadAppImport({
        filePath: it.thumbPath,
        shotDay: day,
        width: it.width,
        height: it.height,
        city: place,
        locErr
      })
      if (resp.verdict === 'NEW') {
        uploadedCount.value++
        uploadedBytes.value += resp.thumbSize || 0
      } else {
        dupCount.value++
      }
    } catch (e) {
      lastErr = e.message || '上传失败'
      console.warn('导入失败：' + it.name, lastErr)
    } finally {
      removeTempFile(it.thumbPath)
    }
    pct.value = ((i + 1) / items.length) * 100
  }
  state.value = uploadedCount.value > 0 ? 'done' : 'error'
  if (state.value === 'error') {
    errorMsg.value = lastErr || '一张都没传上去，检查网络后再试'
  } else {
    stepIdx.value = 3
  }
}

function onPrimary() {
  if (state.value === 'done') {
    // 导入完回首页：那年今日就在首页，不需要再让用户自己找
    uni.redirectTo({ url: '/pages/home/index' })
    return
  }
  if (state.value === 'idle' || state.value === 'error') {
    pickAndImport()
    return
  }
  back()
}

function back() {
  // 优先回上一页（首页/我的/时间线进来的都能原路返回）；栈空时落首页
  uni.navigateBack({ fail: () => uni.redirectTo({ url: '/pages/home/index' }) })
}
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background-color: $field;
  @include safelight(80%, 0%, 50%);
  background-size: 100% 320px;
  background-repeat: no-repeat;
  padding: 30px $gutter 26px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}

/* ---------------- 抬头 ---------------- */
.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.head-main {
  flex: 1 1 auto;
  min-width: 0;
}
.head-rule {
  height: 1px;
  background-color: $z4;
}
.head-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 8px;
}
.legend {
  @include legend;
  color: $z7;
}
.title {
  display: block;
  margin-top: 14px;
  font-size: 24px;
  line-height: 1.2;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: $z10;
}
.sub {
  display: block;
  margin-top: 7px;
  font-size: 12.5px;
  line-height: 1.6;
  color: $text-mid;
}
/* 关闭：方纸片 + 两笔画的 × */
.close {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  margin-top: 10px;
  position: relative;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z5;
  @include press(0.94);
}
.x {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 14px;
  height: 1.3px;
  background-color: $z9;
}
.x-a {
  transform: translate(-50%, -50%) rotate(45deg);
}
.x-b {
  transform: translate(-50%, -50%) rotate(-45deg);
}

/* ---------------- 进度：zone 尺 ---------------- */
.gauge {
  padding-top: 40px;
}
.gauge-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.gauge-num {
  @include quantity;
  font-size: 54px;
  line-height: 0.9;
  font-weight: 600;
  letter-spacing: -0.04em;
  color: $z10;
}
.gauge-k {
  @include legend;
  font-size: 11px;
  color: $z7;
}
.ramp {
  display: flex;
  gap: 2px;
  margin-top: 16px;
  height: 12px;
}
.seg {
  flex: 1 1 auto;
  opacity: 0.14;
  transition: opacity 240ms $ease-out;
  &.lit {
    opacity: 1;
  }
}

.stat {
  display: block;
  padding-top: 14px;
  font-size: 12.5px;
  line-height: 1.6;
  color: $text-mid;
}

/* ---------------- 显影槽：一条底片上的四格 = 四步 ---------------- */
.tank {
  margin-top: 24px;
  background-color: #0f1113;
  box-shadow: inset 0 0 0 1px $z4;
}
.perf {
  width: 100%;
  @include film-perf(11px, 16px);
}
.tank-cells {
  display: flex;
  gap: 4px;
  padding: 0 5px;
}
.tcell {
  @include film-cell;
  flex: 1 1 0;
  min-width: 0;
  height: 170px;
  padding: 9px 8px 10px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  transition: background-color 240ms $ease-out, box-shadow 240ms $ease-out;
}
.tcell-no {
  @include quantity;
  font-size: 11px;
  line-height: 1;
  color: $z7;
  transition: color 240ms $ease-out;
}
.tcell-t {
  font-size: 13px;
  line-height: 1.2;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: $z7;
  transition: color 240ms $ease-out;
}
.tcell.on {
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $mag-hi, inset 0 -3px 0 $mag-hi;

  .tcell-no {
    color: $z9;
  }
  .tcell-t {
    color: $z10;
    font-weight: 600;
  }
}
.tcell.done {
  box-shadow: inset 0 0 0 1px $z5;
}
.tcell-done {
  position: absolute;
  right: 8px;
  top: 9px;
  width: 10px;
  height: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.tick {
  width: 4px;
  height: 8px;
  margin-top: -2px;
  border-right: 1.3px solid $z9;
  border-bottom: 1.3px solid $z9;
  transform: rotate(45deg);
}

/* ---------------- 省流量读数：纸面三格 ---------------- */
.kpi {
  display: flex;
  align-items: stretch;
  margin-top: 26px;
  background-color: $paper;
  @include paper-fiber;
}
.kpi-cell {
  flex: 1 1 0;
  min-width: 0;
  padding: 12px 10px 13px;
  border-left: 1px solid $rule-paper;

  &:first-child {
    border-left: 0;
    padding-left: 12px;
  }
}
.kpi-k {
  display: block;
  @include legend;
  color: $ink-dim;
}
.kpi-v {
  display: block;
  margin-top: 8px;
  @include quantity;
  font-size: 15px;
  font-weight: 600;
  color: $ink;

  &.hl {
    color: $sig-d;
  }
}

.note {
  margin-top: auto;
  padding: 20px 0 14px;
  font-size: 12px;
  line-height: 1.7;
  color: $text-mid;
}

.primary-btn {
  width: 100%;
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: $mag;
  color: $z10;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.04em;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);
  @include press(0.985);
}

.err {
  margin-top: 12px;
  font-size: 12px;
  line-height: 1.6;
  color: $sig;
}

@include reduce-motion {
  .tcell,
  .tcell-no,
  .tcell-t,
  .seg {
    transition-duration: 1ms;
  }
}
</style>
