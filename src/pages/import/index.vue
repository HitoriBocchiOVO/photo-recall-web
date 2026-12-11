<template>
  <view class="page">
    <view class="head">
      <view>
        <text class="title">{{ title }}</text>
        <text class="sub">{{ sub }}</text>
      </view>
      <view class="close" @tap="back">×</view>
    </view>

    <view class="ring-wrap">
      <view class="ring" :style="{ '--p': pct }">
        <text class="ring-txt">{{ pctText }}</text>
      </view>
    </view>

    <text class="stat">{{ statText }}</text>

    <view class="steps">
      <view
        v-for="(s, i) in stepLabels"
        :key="s"
        class="step"
        :class="{ on: stepIdx === i, done: stepIdx > i }"
      >
        {{ s }}
      </view>
    </view>

    <view class="kpi">
      <view class="kpi-item">
        <text class="kpi-k">本次上传</text>
        <text class="kpi-v">{{ humanSize(uploadedBytes) }}</text>
      </view>
      <view class="kpi-item">
        <text class="kpi-k">传原图约</text>
        <text class="kpi-v">{{ humanSize(uploadedBytes * 22) }}</text>
      </view>
      <view class="kpi-item">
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
import { computed, ref } from 'vue'
import { api, uploadOne } from '@/api'
import { describeImage } from '@/utils/image'

/**
 * P4 导入：选图 → 本地算哈希/缩略图 → 服务端判定去重 → 只传缩略图。
 *
 * 状态机：idle → scan → check → upload → done | error
 * 关键取舍（都写进 UI 文案里，用户要知道发生了什么）：
 *  1. 命中的照片一个字节都不传（传原图要 4.2GB，我们只传 165MB）
 *  2. 屏幕可以关，但别关 App —— 不假装能后台驻留
 */
const stepLabels = ['扫描', '去重', '上传', '完成']

const state = ref('idle')
const stepIdx = ref(0)
const pct = ref(0)
const errorMsg = ref('')

const totalCount = ref(0)
const uniqueItems = ref([])
const uploadedCount = ref(0)
const uploadedBytes = ref(0)
const dupCount = ref(0)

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
      return '还没有选择照片'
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
  let checkResp
  try {
    checkResp = await api.importCheck(
      metas.map((m) => ({
        fileHash: m.fileHash,
        pHash: m.pHash,
        shotTime: m.shotDay + ' 12:00:00',
        width: m.width,
        height: m.height,
        city: ''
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
        city: ''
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

/** 选图：H5 用 input[type=file]（uni.chooseImage 在 H5 同样可选多张）。 */
function chooseImages() {
  return new Promise((resolve) => {
    uni.chooseImage({
      count: 20,
      sizeType: ['original'],
      sourceType: ['album'],
      success(res) {
        const files = res.tempFiles || []
        const list = files.map((f, i) => ({
          file: f,
          name: (f.name || res.tempFilePaths[i] || 'image').split('/').pop()
        }))
        resolve(list)
      },
      fail() {
        resolve([])
      }
    })
  })
}

function onPrimary() {
  if (state.value === 'done') {
    // 导入完回首页：那年今日就在首页，不需要再让用户自己找（之前跳回忆页，那页还是个死角）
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
  background-color: $pr-bg;
  padding: 56px 24px 34px;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}
.title {
  display: block;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.2px;
  color: $pr-text;
}
.sub {
  display: block;
  margin-top: 6px;
  font-size: 12px;
  color: $pr-text-dim;
}
.close {
  width: 30px;
  height: 30px;
  line-height: 28px;
  text-align: center;
  border-radius: 50%;
  background-color: rgba(255, 255, 255, 0.08);
  color: #fff;
  font-size: 18px;
}

.ring-wrap {
  display: flex;
  justify-content: center;
  padding: 44px 0 8px;
}
.ring {
  width: 168px;
  height: 168px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  background: conic-gradient(#e8b96b calc(var(--p) * 1%), #23242d 0);
}
.ring::after {
  content: '';
  position: absolute;
  left: 18px;
  top: 18px;
  right: 18px;
  bottom: 18px;
  border-radius: 50%;
  background-color: $pr-bg;
}
.ring-txt {
  position: relative;
  z-index: 2;
  font-size: 30px;
  font-weight: 600;
  letter-spacing: -1px;
  color: #f0eee9;
}

.stat {
  display: block;
  padding-top: 14px;
  text-align: center;
  font-size: 13px;
  color: $pr-text-dim;
}

.steps {
  display: flex;
  gap: 8px;
  margin-top: 34px;
}
.step {
  flex: 1;
  text-align: center;
  font-size: 11px;
  letter-spacing: 0.5px;
  color: #55555e;
  padding-top: 10px;
  border-top: 1px solid #23242d;

  &.on {
    color: $pr-film;
    border-top-color: $pr-film;
  }
  &.done {
    color: #8f8f98;
    border-top-color: #3a3b45;
  }
}

.kpi {
  display: flex;
  gap: 10px;
  margin-top: 22px;
}
.kpi-item {
  flex: 1;
  padding: 16px 14px;
  border-radius: 14px;
  background-color: #14151b;
  border: 1px solid $pr-line;
}
.kpi-k {
  display: block;
  font-size: 11px;
  color: #6b6b74;
}
.kpi-v {
  display: block;
  margin-top: 8px;
  font-size: 16px;
  font-weight: 600;
  color: #e8e6e1;

  &.hl {
    color: $pr-film;
  }
}

.note {
  margin-top: auto;
  padding-bottom: 14px;
  font-size: 11px;
  line-height: 1.7;
  color: #55555e;
}

.primary-btn {
  width: 100%;
  height: 50px;
  line-height: 50px;
  text-align: center;
  border-radius: 16px;
  background-color: $pr-action;
  color: #160a05;
  font-size: 15px;
  font-weight: 600;

  @include press(0.985);

  &.done {
    background-color: $pr-film;
  }
}

.err {
  margin-top: 12px;
  font-size: 12px;
  color: #ff8a65;
  line-height: 1.6;
}
</style>
