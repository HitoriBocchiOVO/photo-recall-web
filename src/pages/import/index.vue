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

    <!-- 本批风格：整批选一次（默认原片）。非破坏性 —— 上传的仍是原色缩略图，
         这条配方只是 formData 里的两个字段；预览用待传第一张的本地缩略图套纯 CSS -->
    <view class="style" v-if="state === 'style'">
      <view class="style-head">
        <text class="style-t">本批风格</text>
        <text class="style-n">待传 {{ uniqueItems.length }} 张</text>
      </view>
      <view class="style-body">
        <view class="style-win">
          <image
            class="style-img"
            v-if="stylePreviewSrc"
            :src="stylePreviewSrc"
            mode="aspectFill"
            :style="pickedCss ? { filter: pickedCss } : null"
          />
        </view>
        <view class="chips">
          <view
            class="chip"
            :class="{ on: pickedId === o.id }"
            v-for="o in styleOptions"
            :key="o.id || 'origin'"
            @tap="pickStyle(o)"
          >
            <text class="chip-t">{{ filterName(o.id) }}</text>
          </view>
        </view>
      </view>
      <!-- 程度（0..100）：选了预设才有；原片没有强度可言。与风格抽屉同一条口径 -->
      <view class="style-deg" v-if="pickedId">
        <view class="style-deg-head">
          <text class="style-deg-k">程度</text>
          <text class="style-deg-v">{{ pickedStrength }}%</text>
        </view>
        <view class="style-deg-bar">
          <slider
            :value="pickedStrength"
            :min="0"
            :max="100"
            :step="1"
            block-size="16"
            @changing="onStrength"
            @change="onStrength"
          />
        </view>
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
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { api, uploadOne, uploadAppImport, ensureDevice } from '@/api'
import { describeImage, shotDayOf } from '@/utils/image'
import { currentPlace, lastPlaceError } from '@/utils/location'
import { filterOptions, filterCss, filterName, normalizeStrength } from '@/utils/filters'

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

/* ---------------- 本批风格（P0） ----------------
   整批只选一次，默认原片。滤镜只是一条配方：上传的字节、fileHash、pHash、
   plus.zip.compressImage 的压缩参数一个都不动（SPEC §0.1）。 */
const styleOptions = filterOptions()
const pickedId = ref('')
const pickedVersion = ref(null)
/** 整批风格的程度 0..100（默认 100；原片时无意义、滑块隐藏） */
const pickedStrength = ref(100)
const pickedCss = computed(() => filterCss(pickedId.value, pickedVersion.value, pickedStrength.value))
/** 小预览用的本地缩略图（待传列表第一张） */
const stylePreviewSrc = ref('')
let stylePreviewUrl = ''
/** 暂停点：选完风格后由主按钮触发的那一步上传 */
let pendingUpload = null

function pickStyle(o) {
  pickedId.value = o.id || ''
  pickedVersion.value = o.id ? o.version : null
}

/** 拖程度滑块：@changing 实时 / @change 收尾，两处都只改这一个数（预览随之重算） */
function onStrength(e) {
  const v = e && e.detail ? e.detail.value : pickedStrength.value
  pickedStrength.value = normalizeStrength(v)
}

/** 预览源：当前待传列表第一张的本地缩略图（H5 = thumbBlob 的 objectURL，App = thumbPath） */
function makeStylePreview() {
  if (stylePreviewUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) URL.revokeObjectURL(stylePreviewUrl)
  stylePreviewUrl = ''
  const first = uniqueItems.value[0]
  if (!first) {
    stylePreviewSrc.value = ''
    return
  }
  if (first.thumbBlob && typeof URL !== 'undefined' && URL.createObjectURL) {
    stylePreviewUrl = URL.createObjectURL(first.thumbBlob)
    stylePreviewSrc.value = stylePreviewUrl
  } else {
    stylePreviewSrc.value = first.thumbPath || ''
  }
}

/**
 * 上传前停一拍：这一拍就是「选图之后 / 开始上传之前」。
 * 之所以必须停：整批风格要看得见预览才选得动，而上传是一口气跑完的 ——
 * 不停的话选项条只会在进度条后面闪过，谁也选不到。
 */
function enterStyleStep(run) {
  pendingUpload = run
  state.value = 'style'
  // 去重走完、上传还没开始 —— 底片槽停在「去重」那格，别提前点亮「上传」
  stepIdx.value = 1
  pct.value = 0
  makeStylePreview()
}

/**
 * 停在「选风格」这一步就离开（点 × 或页面卸载）：上传还没跑，App 端
 * plus.zip.compressImage 产出的临时缩略图不会有人删 —— 在这里清掉，别在设备上留垃圾。
 * 已进入上传的（state !== 'style'）由每张的 finally 负责，这里不碰。
 */
function cleanupStyleTemp() {
  if (state.value !== 'style') return
  const items = uniqueItems.value || []
  for (let i = 0; i < items.length; i++) {
    if (items[i] && items[i].thumbPath) removeTempFile(items[i].thumbPath)
  }
  uniqueItems.value = []
  pendingUpload = null
}

onUnmounted(() => {
  cleanupStyleTemp()
  if (stylePreviewUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) URL.revokeObjectURL(stylePreviewUrl)
  stylePreviewUrl = ''
})

const stateLabel = computed(() => {
  switch (state.value) {
    case 'scan': return '读取中'
    case 'check': return '判重中'
    case 'style': return '选风格'
    case 'upload': return '上传中'
    case 'done': return '完成'
    case 'dup': return '已导过'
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
    case 'style':
      return '挑一种冲印风格'
    case 'upload':
      return '正在上传缩略图'
    case 'done':
      return '都就位了'
    case 'dup':
      return '这些照片都导过了'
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
    case 'style':
      return '整批统一；照片字节不变，只记一条风格配方'
    case 'upload':
      return '只传缩略图，不传原图 —— 这是省流量的关键'
    case 'done':
      return dupCount.value > 0 ? `另有 ${dupCount.value} 张之前导过，帮你跳过了` : '以后每天 20:00 给你看一张过去的今天'
    case 'dup':
      return '一张都没传 —— 同图、连拍、压缩副本都算重复'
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
    case 'style':
      return `待传 ${uniqueItems.value.length} 张 · 选好风格就上传`
    case 'upload':
      return `待传 ${uniqueItems.value.length} 张 · 已完成 ${uploadedCount.value} 张`
    case 'done':
      return `${uploadedCount.value} 张已就位 · 跳过 ${dupCount.value} 张重复`
    case 'dup':
      return `0 张新照片 · 跳过 ${dupCount.value} 张重复`
    case 'error':
      return errorMsg.value
    default:
      return '还没选照片 —— 选好之后，进度会一格一格亮上来'
  }
})

const noteText = computed(() => {
  if (state.value === 'done') return '这些照片只在你自己的账号里，不会出现在任何公开位置'
  // style 态还没开始上传，不能说「在后台继续」
  if (state.value === 'style') return '选好后点下面按钮开始上传'
  if (state.value === 'dup') return '没上传任何图片 —— 它们已经在你的时间线里了'
  return '屏幕可以关掉，导入会在后台继续 —— 但别关掉 App'
})

const primaryText = computed(() => {
  if (state.value === 'done') return '去看那年今天'
  if (state.value === 'dup') return '重新选照片'
  if (state.value === 'style') return '按这个风格上传'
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
  // 每批都从原片起：上一批选过的风格不能跟着这批走
  pickedId.value = ''
  pickedVersion.value = null
  pickedStrength.value = 100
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

  // 整批都重复：一张都没传 —— 这是「已导过」，不是「完成」
  if (!uniqueItems.value.length) {
    state.value = 'dup'
    stepIdx.value = 1
    return
  }

  // 3) 本批风格：上传前停一拍，选完由主按钮触发 uploadH5Batch
  enterStyleStep(() => uploadH5Batch(place))
}

/** H5：逐张上传缩略图（字节仍是原色；filterId/filterVersion 只作为 formData 字段带走） */
async function uploadH5Batch(place) {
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
        city: place,
        filterId: pickedId.value,
        filterVersion: pickedId.value ? pickedVersion.value : null,
        filterStrength: pickedId.value ? pickedStrength.value : null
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
  // 每批都从原片起（与 pickAndImport 同一口径）
  pickedId.value = ''
  pickedVersion.value = null
  pickedStrength.value = 100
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

  // 2) 本批风格：上传前停一拍（与 H5 同一处），选完由主按钮触发 uploadAppBatch
  uniqueItems.value = items
  enterStyleStep(() => uploadAppBatch(placePromise))
}

/** App：逐张上传已压缩的缩略图 → 服务端算哈希/去重/落库（只多带两个 formData 字段） */
async function uploadAppBatch(placePromise) {
  state.value = 'upload'
  stepIdx.value = 2
  pct.value = 0
  const items = uniqueItems.value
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
        locErr,
        filterId: pickedId.value,
        filterVersion: pickedId.value ? pickedVersion.value : null,
        filterStrength: pickedId.value ? pickedStrength.value : null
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
  // 三分支：传上去了 = done；一张没传但全是重复 = dup（不是成功，也不是出错）；其余才是 error
  if (uploadedCount.value > 0) {
    state.value = 'done'
    stepIdx.value = 3
  } else if (dupCount.value > 0) {
    state.value = 'dup'
    stepIdx.value = 1
  } else {
    state.value = 'error'
    errorMsg.value = lastErr || '一张都没传上去，检查网络后再试'
  }
}

function onPrimary() {
  if (state.value === 'style') {
    // 选完风格，接着走上传那一步（只有这一个时机能把整批风格带上去）
    const run = pendingUpload
    pendingUpload = null
    if (run) run()
    return
  }
  if (state.value === 'dup') {
    // 整批都导过了：重选一批，而不是当成功收尾
    pickAndImport()
    return
  }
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
  // style 态离开：App 端压缩出的临时缩略图先清掉再走
  cleanupStyleTemp()
  // 页面栈 > 1 才用 navigateBack 原路返回；直接打开/刷新时栈只有 1 层，
  // H5 上 navigateBack 会静默无效（连 fail 都不触发）→ 显式 redirectTo 兜底
  let stackLen = 0
  try {
    stackLen = (typeof getCurrentPages === 'function' && getCurrentPages() && getCurrentPages().length) || 0
  } catch (e) {
    stackLen = 0
  }
  if (stackLen > 1) {
    uni.navigateBack({ fail: () => uni.redirectTo({ url: '/pages/home/index' }) })
  } else {
    uni.redirectTo({ url: '/pages/home/index' })
  }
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

/* ---------------- 本批风格：整批一次选（默认原片） ---------------- */
.style {
  margin-top: 22px;
  padding-top: 14px;
  border-top: 1px solid $z4;
}
.style-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.style-t {
  font-size: 13px;
  line-height: 1.3;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: $z10;
}
.style-n {
  @include quantity;
  font-size: 11.5px;
  line-height: 1.3;
  color: $z7;
}
.style-body {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-top: 12px;
}
/* 小预览：待传第一张套当前选中的 css（纯 CSS，不烘焙、不改字节） */
.style-win {
  flex: 0 0 auto;
  width: 84px;
  height: 84px;
  overflow: hidden;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z4;
}
.style-img {
  width: 100%;
  height: 100%;
  display: block;
}
.chips {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 0 13px;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z4;
  transition: box-shadow 180ms $ease-out, background-color 180ms $ease-out;
  @include press(0.97);

  &.on {
    background-color: $z2;
    box-shadow: inset 0 0 0 1px $mag-hi, inset 0 -3px 0 $mag-hi;
  }
}
.chip-t {
  font-size: 12px;
  line-height: 1.2;
  color: $z7;
  transition: color 180ms $ease-out;

  .chip.on & {
    color: $z10;
    font-weight: 600;
  }
}

/* ---------------- 程度（0..100）：选了预设才出现，与风格抽屉同一条口径 ---------------- */
.style-deg {
  margin-top: 14px;
}
.style-deg-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.style-deg-k {
  @include legend;
  color: $z7;
}
.style-deg-v {
  @include quantity;
  font-size: 12px;
  line-height: 1;
  color: $z10;
}
/* uni <slider> 默认是蓝色 —— 换成本世界的 zone ramp / 洋红（只用既有 token） */
.style-deg-bar {
  margin-top: 2px;

  :deep(uni-slider) {
    display: block;
    margin: 0;
  }
  :deep(.uni-slider-tap-area) {
    padding: 10px 0;
  }
  :deep(.uni-slider-handle-wrapper) {
    height: 2px;
    border-radius: 0;
    background-color: $z5;
  }
  :deep(.uni-slider-track) {
    border-radius: 0;
    background-color: $mag-hi;
  }
  :deep(.uni-slider-thumb) {
    background-color: $z10;
    box-shadow: 0 0 0 1px $z0;
  }
}

@include reduce-motion {
  .tcell,
  .tcell-no,
  .tcell-t,
  .seg,
  .chip,
  .chip-t {
    transition-duration: 1ms;
  }
}
</style>
