<template>
  <view class="page">
    <view class="head">
      <view class="head-main">
        <view class="head-rule"></view>
        <view class="head-top">
          <text class="legend">挑自己的照片</text>
          <text class="legend-num">已选 {{ selected.length }} 张</text>
        </view>
        <text class="title">添加照片到「{{ albumName }}」</text>
      </view>
      <view class="close" @tap="back">
        <view class="x x-a"></view>
        <view class="x x-b"></view>
      </view>
    </view>

    <view class="bar">
      <text class="bar-note">一次最多 200 张；这里是你的私人照片，挑中的才会放进相册</text>
      <view class="done-btn" :class="{ off: !selected.length, busy: submitting }" @tap="submit">
        <text class="done-t">{{ submitting ? '请稍候…' : '完成' }}</text>
      </view>
    </view>

    <view v-if="loading && !items.length" class="sk-grid">
      <view class="sk sk-cell" v-for="n in 9" :key="'sk' + n"></view>
    </view>
    <view v-else-if="errorMsg" class="err-wrap">
      <pr-error :msg="errorMsg" @retry="reload" />
    </view>
    <view v-else-if="!items.length" class="empty">
      <view class="blank-print">
        <view class="plus plus-h"></view>
        <view class="plus plus-v"></view>
      </view>
      <view class="empty-body">
        <text class="empty-title">还没有可挑的照片</text>
        <text class="empty-sub">你自己的时间线是空的，先导入几张再来</text>
        <view class="empty-btn" @tap="back">返回相册</view>
      </view>
    </view>

    <scroll-view
      v-else
      class="tl"
      scroll-y
      :show-scrollbar="false"
      @scrolltolower="onReachBottom"
    >
      <!-- 3 列接触印相：点一张选中（洋红框 + 勾），再点取消 -->
      <view class="grid">
        <view
          class="cell"
          :class="{ on: isPicked(it.id) }"
          v-for="it in items"
          :key="it.id"
          @tap="toggle(it)"
        >
          <pr-image class="cell-img" :src="it.url" :filter="it.filterCss" mode="aspectFill" />
          <!-- 选中框必须压在照片上面（inset box-shadow 会被子元素盖住，所以单独一层） -->
          <view class="frame" v-if="isPicked(it.id)"></view>
          <view class="tick" v-if="isPicked(it.id)">
            <view class="tick-mark"></view>
          </view>
        </view>
      </view>

      <view class="end">
        <view class="end-rule"></view>
        <!-- 分页失败：原地给一行可点的重试，已加载的照片留在屏上 -->
        <text v-if="moreError" class="end-t end-retry" @tap="loadMore">加载失败，点击重试</text>
        <text v-else class="end-t">{{ hasMore ? '上滑加载更多' : '这已经是最后一张了' }}</text>
      </view>
    </scroll-view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import PrImage from '@/components/pr-image.vue'
import PrError from '@/components/pr-error.vue'
import { api, thumbUrl, ensureDevice } from '@/api'
import { filterCss, normalizeStrength } from '@/utils/filters'

/**
 * 共享相册 · 挑照片（二级页 · 无 tab-bar）。
 *
 * <p>列表 = 我自己的时间线（`/api/timeline`，游标分页），3 列接触印相；点一张选中、再点取消。
 * 「完成」把选中的 id 交给 `/api/album/{id}/photos`（后端只认我自己的照片，已在相册里的跳过）；
 * 成功后 toast「已加入 X 张（Y 张已在相册里）」并回相册详情。</p>
 *
 * <p>回相册后要刷新：写 `pr_album_added = 相册 id`，相册详情页 onShow 读它后重拉第一页并清掉标记。</p>
 *
 * <p>布局硬约束同时间线：根 `.page` 定死 `height:100vh; overflow:hidden`，
 * 内部 scroll-view `flex:1; min-height:0`，否则 @scrolltolower 永不触发。</p>
 */
/** 一次最多 200 张（SPEC §0.1-11 单次 photoIds ≤ 200） */
const LIMIT = 200

const albumId = ref(0)
const albumName = ref('相册')
/** 相册创建者 / 我是不是家庭 OWNER：只为「回相册」时把 query 原样带回去 */
const creatorId = ref(0)
const ownerFlag = ref(false)

const loading = ref(true)
const errorMsg = ref('')
const items = ref([])
const cursor = ref('')
const hasMore = ref(false)
/** 分页（loadMore）失败：只在底部出一行「点击重试」，不顶替已加载的照片 */
const moreError = ref(false)
/** 已选照片 id（保持选择顺序；提交时原样发给后端） */
const selected = ref([])
const submitting = ref(false)

function toast(msg) {
  uni.showToast({ title: msg, icon: 'none' })
}

/** 查询参数可能已被平台解码、也可能只解过一次（H5 query 二次编码）—— 解到稳定为止 */
function safeDecode(s) {
  if (!s) return ''
  let cur = String(s)
  for (let i = 0; i < 2; i++) {
    let next
    try {
      next = decodeURIComponent(cur)
    } catch (e) {
      break
    }
    if (next === cur) break
    cur = next
  }
  return cur
}

function mapItems(list) {
  return (list || []).map((it) => ({
    id: it.id,
    url: thumbUrl(it.id),
    filterCss: filterCss(it.filterId, it.filterVersion, it.filterStrength),
    filterStrength: normalizeStrength(it.filterStrength)
  }))
}

/* ---------------- 加载 ---------------- */

async function reload() {
  loading.value = true
  errorMsg.value = ''
  moreError.value = false
  cursor.value = ''
  hasMore.value = false
  try {
    await ensureDevice()
    const page = (await api.timeline('', 30)) || {}
    items.value = mapItems(page.items)
    cursor.value = page.nextCursor || ''
    hasMore.value = !!page.hasMore
  } catch (e) {
    errorMsg.value = (e && e.message) || '加载失败'
    items.value = []
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  if (!hasMore.value || !cursor.value || loading.value) return
  loading.value = true
  moreError.value = false
  try {
    const page = (await api.timeline(cursor.value, 30)) || {}
    items.value = items.value.concat(mapItems(page.items))
    cursor.value = page.nextCursor || ''
    hasMore.value = !!page.hasMore
  } catch (e) {
    // 分页失败不写 errorMsg —— 已加载的照片不能被整页错误顶掉
    if (!items.value.length) {
      errorMsg.value = (e && e.message) || '加载失败'
    } else {
      moreError.value = true
    }
  } finally {
    loading.value = false
  }
}

/** 触底自动加载：分页失败后不再自动重试，改由用户点底部那一行重试 */
function onReachBottom() {
  if (moreError.value) return
  loadMore()
}

onLoad((options) => {
  const o = options || {}
  const id = Number(safeDecode(o.id))
  albumId.value = Number.isFinite(id) && id > 0 ? Math.floor(id) : 0
  albumName.value = safeDecode(o.name) || '相册'
  const c = Number(safeDecode(o.creator))
  creatorId.value = Number.isFinite(c) && c > 0 ? Math.floor(c) : 0
  ownerFlag.value = String(safeDecode(o.owner) || '') === '1'
  reload()
})

/* ---------------- 选择 ---------------- */

function isPicked(id) {
  return selected.value.indexOf(id) >= 0
}

function toggle(it) {
  if (!it || !it.id) return
  const i = selected.value.indexOf(it.id)
  if (i >= 0) {
    selected.value.splice(i, 1)
    return
  }
  if (selected.value.length >= LIMIT) {
    toast('一次最多 200 张')
    return
  }
  selected.value.push(it.id)
}

/* ---------------- 完成 ---------------- */

async function submit() {
  if (submitting.value) return
  if (!albumId.value) {
    toast('相册不见了')
    return
  }
  const ids = selected.value.slice()
  if (!ids.length) {
    toast('请选择照片')
    return
  }
  submitting.value = true
  try {
    const res = (await api.albumAddPhotos(albumId.value, ids)) || {}
    const added = Number(res.added) || 0
    const skipped = Number(res.skipped) || 0
    let msg = `已加入 ${added} 张`
    if (skipped > 0) msg += `（${skipped} 张已在相册里）`
    uni.showToast({ title: msg, icon: 'none' })
    // 通知相册详情页：从挑照片页回来要重拉第一页
    uni.setStorageSync('pr_album_added', albumId.value)
    // 导航是异步的、可能失败（或抛错）→ 兜底复位，别让「完成」永久禁用
    setTimeout(() => {
      try {
        back()
      } catch (e) {
        // 导航抛错也要把按钮放开（下面的兜底复位已覆盖）
      }
      setTimeout(() => {
        submitting.value = false
      }, 500)
    }, 260)
  } catch (e) {
    submitting.value = false
    toast((e && e.message) || '添加失败')
  }
}

/* ---------------- 返回相册 ---------------- */

function albumUrl() {
  if (!albumId.value) return '/pages/family/index'
  return (
    '/pages/family/timeline?id=' +
    albumId.value +
    '&name=' +
    encodeURIComponent(albumName.value || '') +
    '&creator=' +
    creatorId.value +
    '&owner=' +
    (ownerFlag.value ? 1 : 0)
  )
}

function back() {
  // 优先原路返回（从相册详情进来的就回相册）；直接打开 / 刷新时页面栈只有 1 层，
  // H5 上 navigateBack 会静默无效（连 fail 都不触发）→ 显式 redirectTo 兜底回相册
  let stackLen = 0
  try {
    stackLen = (typeof getCurrentPages === 'function' && getCurrentPages() && getCurrentPages().length) || 0
  } catch (e) {
    stackLen = 0
  }
  if (stackLen > 1) {
    uni.navigateBack({ fail: () => uni.redirectTo({ url: albumUrl() }) })
  } else {
    uni.redirectTo({ url: albumUrl() })
  }
}
</script>

<style scoped lang="scss">
.page {
  /* 必须定死高度让 scroll-view 自己滚：min-height 会让内容把容器撑高、scrolltolower 永不触发 */
  height: 100vh;
  overflow: hidden;
  background-color: $field;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
}

/* ---------------- 抬头 ---------------- */
.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 30px $gutter 14px;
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
  gap: 12px;
  padding-top: 8px;
}
.legend {
  @include legend;
  color: $z7;
  white-space: nowrap;
}
/* 已选 N 张 = 读数，走等宽 */
.legend-num {
  @include quantity;
  font-size: 11px;
  line-height: 1.4;
  font-weight: 500;
  letter-spacing: 0.14em;
  color: $z7;
  white-space: nowrap;
}
.title {
  display: block;
  margin-top: 14px;
  font-size: 22px;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: $z10;
  overflow-wrap: break-word;
}
/* 返回：方纸片 + 两笔画的 ×（与导入页同一个做法；44px 保证点按区） */
.close {
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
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

/* ---------------- 操作条：说明 + 完成 ---------------- */
.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 $gutter 12px;
}
.bar-note {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  line-height: 1.6;
  color: $z7;
}
/* 本页唯一的洋红动作：完成 */
.done-btn {
  flex: 0 0 auto;
  min-height: 44px;
  padding: 0 22px;
  display: flex;
  align-items: center;
  background-color: $mag;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);
  @include press(0.96);

  &.off {
    background-color: $z3;
    box-shadow: inset 0 0 0 1px $z5;

    .done-t {
      color: $z6;
    }
  }
  &.busy {
    opacity: 0.6;
  }
}
.done-t {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z10;
}

/* ---------------- 骨架：排线 ---------------- */
.sk-grid {
  flex: 1;
  padding: 4px $gutter;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px;
  align-content: start;
}
.sk {
  @include hatch-skeleton;
}
.sk-cell {
  aspect-ratio: 1 / 1;
}

.err-wrap {
  padding: 0 $gutter;
}

/* ---------------- 空态：空白印相 ---------------- */
.empty {
  padding: 34px $gutter 0;
}
.blank-print {
  position: relative;
  height: 176px;
  background-color: $z3;
  border: 1px dashed $z5;
  display: flex;
  align-items: center;
  justify-content: center;
}
.plus {
  position: absolute;
  background-color: $z6;
}
.plus-h {
  width: 26px;
  height: 1px;
}
.plus-v {
  width: 1px;
  height: 26px;
}
.empty-body {
  padding-top: 16px;
}
.empty-title {
  display: block;
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z10;
}
.empty-sub {
  display: block;
  margin-top: 6px;
  font-size: 13px;
  line-height: 1.6;
  color: $text-mid;
}
.empty-btn {
  display: inline-block;
  margin-top: 18px;
  padding: 13px 28px;
  line-height: 1.3;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z10;
  background-color: $z1;
  box-shadow: inset 0 0 0 1px $z5;
  @include press(0.97);
}

/* ---------------- 3 列接触印相 ---------------- */
.tl {
  flex: 1;
  min-height: 0;   /* 纵向 flex 子项默认 min-height:auto 会被内容撑开，必须显式归零才能内部滚动 */
  padding: 0 $gutter;
  box-sizing: border-box;
}
.grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px;
  margin-top: 4px;
}
.cell {
  position: relative;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  background-color: $z3;
  @include press(0.99);
}
.cell-img {
  width: 100%;
  height: 100%;
}
/* 选中框：压在照片上面的一层细框（洋红 = 被选中的那张） */
.frame {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  box-shadow: inset 0 0 0 2px $mag;
}
/* 勾：洋红方块 + 一笔 CSS 勾（不用字体字符当图标） */
.tick {
  position: absolute;
  right: 0;
  top: 0;
  width: 22px;
  height: 22px;
  background-color: $mag;
  display: flex;
  align-items: center;
  justify-content: center;
}
.tick-mark {
  width: 6px;
  height: 11px;
  border-right: 1.6px solid $z10;
  border-bottom: 1.6px solid $z10;
  transform: rotate(40deg) translate(-1px, -1px);
}

.end {
  padding: 26px 0 28px;
}
.end-rule {
  height: 1px;
  background-color: $z4;
}
.end-t {
  display: block;
  padding-top: 12px;
  text-align: center;
  font-size: 11px;
  letter-spacing: 0.12em;
  color: $z7;
}
/* 分页失败的重试：还是那一行小字，只是整行可点并撑到 44px 点按区 */
.end-retry {
  padding: 16px 0 14px;
  line-height: 1.3;
  color: $z9;
  @include press(0.96);
}

@include reduce-motion {
  .close,
  .cell,
  .done-btn,
  .empty-btn,
  .end-retry {
    transition-duration: 1ms;
  }
}
</style>
