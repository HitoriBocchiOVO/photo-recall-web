<template>
  <view class="page">
    <view class="head">
      <view class="head-main">
        <view class="head-rule"></view>
        <view class="head-top">
          <text class="legend-num">{{ legendText }}</text>
          <text class="legend">{{ yearNow }}</text>
        </view>
        <text class="title">{{ placeLabel }}</text>
      </view>
      <view class="close" @tap="back">
        <view class="x x-a"></view>
        <view class="x x-b"></view>
      </view>
    </view>

    <view v-if="loading && !groups.length" class="sk-grid">
      <view class="sk sk-cell" v-for="n in 9" :key="'sk' + n"></view>
    </view>
    <view v-else-if="errorMsg" class="err-wrap">
      <pr-error :msg="errorMsg" @retry="reload" />
    </view>
    <view v-else-if="!groups.length" class="empty">
      <view class="blank-print">
        <view class="plus plus-h"></view>
        <view class="plus plus-v"></view>
      </view>
      <view class="empty-body">
        <!-- 缺 key：不是「空了」，是没有指定地点 —— 给出回列表的出路，不给会永远失败的重试 -->
        <text class="empty-title">{{ noKey ? '没有指定地点' : '这里已经空了' }}</text>
        <view class="empty-btn" @tap="back">{{ noKey ? '返回地点列表' : '返回' }}</view>
      </view>
    </view>

    <scroll-view
      v-else
      class="tl"
      scroll-y
      :show-scrollbar="false"
      @scrolltolower="onReachBottom"
    >
      <view v-for="(g, gi) in groups" :key="g.year" class="group settle-anim" :style="{ animationDelay: gi * 60 + 'ms' }">
        <!-- 年份 = 章节：大号年份 + 张数卷标（未知年份那一章显示「未知」） -->
        <view class="chapter">
          <text class="ch-year" :class="{ unknown: g.year === '未知' }">{{ g.year }}</text>
          <text class="ch-meta">{{ g.items.length }} 张</text>
        </view>
        <view class="ch-rule"></view>

        <!-- 稀疏年份（1–2 张）：印样铺满整行，不留空列 -->
        <view class="plates" v-if="g.items.length < 3" :class="g.items.length === 1 ? 'one' : 'two'">
          <view
            class="plate"
            :class="{ fresh: freshIdx.has(item.id) }"
            :style="freshIdx.has(item.id) ? { animationDelay: freshIdx.get(item.id) * 40 + 'ms' } : null"
            v-for="item in g.items"
            :key="item.id"
            @tap="open(item)"
          >
            <view class="plate-win" :id="'pv-' + item.id">
              <pr-image class="plate-img" :src="item.url" :filter="item.filterCss" mode="aspectFill" />
            </view>
            <view class="plate-cap">
              <text class="plate-date">{{ humanDay(item.day) }}</text>
              <text class="plate-city">{{ item.city || placeLabel }}</text>
            </view>
          </view>
        </view>

        <!-- 密排年份：3 列接触印相 -->
        <view class="grid" v-else>
          <view
            class="cell"
            :class="[cellSpan(g.items.length, i), { fresh: freshIdx.has(item.id) }]"
            :style="freshIdx.has(item.id) ? { animationDelay: freshIdx.get(item.id) * 40 + 'ms' } : null"
            v-for="(item, i) in g.items"
            :key="item.id"
            :id="'pv-' + item.id"
          >
            <pr-image class="cell-img" :src="item.url" :filter="item.filterCss" mode="aspectFill" @tap="open(item)" />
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

    <pr-viewer :show="viewerOn" :src="viewerUrl" :filter="viewerFilterCss" :from="viewerFrom" @close="viewerOn = false">
      <template #foot>
        <view class="viewer-foot">
          <view class="vf-rec">
            <view class="vf-cell">
              <text class="vf-year">{{ viewerYear }}</text>
            </view>
            <view class="vf-cell vf-cell-meta">
              <text class="vf-meta">{{ viewerMeta }}</text>
            </view>
          </view>
          <text class="viewer-del" @tap.stop="deleteCurrent">删除这张</text>
          <text class="viewer-filt" @tap.stop="openFilter">风格</text>
        </view>
      </template>
    </pr-viewer>

    <pr-filter-sheet
      :show="sheetOn"
      :photo-id="sheetId"
      :src="sheetSrc"
      :filter-id="sheetFilterId"
      :filter-version="sheetFilterVersion"
      :filter-strength="sheetFilterStrength"
      @preview="onFilterPreview"
      @close="closeFilterSheet"
      @saved="onFilterSaved"
    />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import PrImage from '@/components/pr-image.vue'
import PrViewer from '@/components/pr-viewer.vue'
import PrFilterSheet from '@/components/pr-filter-sheet.vue'
import PrError from '@/components/pr-error.vue'
import { api, thumbUrl, ensureDevice, confirmDeletePhoto } from '@/api'
import { rectOf } from '@/utils/flip'
import { filterCss, normalizeStrength } from '@/utils/filters'
import { usePhotoFilterSheet } from '@/utils/photoFilter'

/**
 * 按地点回顾 · 某个地点的照片。
 *
 * <p>数据：`/api/place/photos?key=<key>&cursor=<cursor>`，游标分页，返回结构与时间线同构。
 * 分组沿用时间线那套口径：按年分章节，1–2 张的稀疏年给大张印样，≥3 张给 3 列接触印相。</p>
 *
 * <p>页面 query：`key` / `label` 之外，列表页还会带 `count` / `from` / `to`（该地点真实张数与
 * firstDay/lastDay）。抬头读数用它们算「N 张 · 起始年–结束年」；没带就退化回已加载 items 推导。
 * 章节卷标（每年 N 张）仍按已加载 items 计。</p>
 *
 * <p>错误口径：首屏 `reload` 失败走整页 pr-error + retry；分页 `loadMore` 失败只在底部给一行
 * 可点的重试（不顶替已加载的照片，也不自动反复重试）。</p>
 *
 * <p>布局硬约束（时间线实测踩到过）：根 `.page` 必须 `height:100vh; overflow:hidden`，
 * 内部 scroll-view 必须 `flex:1; min-height:0` —— 否则 @scrolltolower 永不触发、分页加载不出来。</p>
 */
const loading = ref(true)
const errorMsg = ref('')
const items = ref([])
const cursor = ref('')
const hasMore = ref(false)
/** 分页（loadMore）失败：只在底部出一行「点击重试」，不顶替已加载的照片 */
const moreError = ref(false)
/** 新到的一批照片 id → 批内序号：逐张 stagger 入场（E3） */
const freshIdx = ref(new Map())
let freshTimer = null

const placeKey = ref('')
const placeLabel = ref('')
/** 列表页传来的该地点真实口径：总张数 / 首末日期。缺失时退化回已加载 items 推导 */
const placeTotal = ref(0)
const placeFrom = ref('')
const placeTo = ref('')
/** 无 key（直接打开 / 参数被截断）：不重试，给空态 + 回列表 */
const noKey = ref(false)
const yearNow = new Date().getFullYear()

/** 查询参数可能已被平台解码，也可能没有 —— 兜一层，解不动就原样用 */
function safeDecode(s) {
  if (!s) return ''
  try {
    return decodeURIComponent(s)
  } catch (e) {
    return s
  }
}

function markFresh(list) {
  const m = new Map()
  list.forEach((it, i) => m.set(it.id, i))
  freshIdx.value = m
  clearTimeout(freshTimer)
  // 动画放完就清掉，避免之后无关的重渲染又触发一次入场
  freshTimer = setTimeout(() => {
    freshIdx.value = new Map()
  }, 1800)
}

function humanDay(day) {
  if (!day) return ''
  const [, m, d] = day.split('-')
  return `${Number(m)}月${Number(d)}日`
}

/** 取四位年份；取不到就给空串 */
function yearOf(day) {
  const y = day ? String(day).slice(0, 4) : ''
  return /^\d{4}$/.test(y) ? y : ''
}

/**
 * 抬头卷标：「N 张 · 起始年–结束年」（同年只写一个年份）。
 *
 * <p>张数与年份段优先用列表页传来的口径（该地点真实的 count / firstDay / lastDay）——
 * 分页只加载了一部分时，抬头仍要读作「这个地点共 N 张」，与列表行同一个读数；
 * query 没带（直接打开等）时退化回已加载 items 推导。</p>
 */
const legendText = computed(() => {
  if (errorMsg.value || noKey.value) return '—'
  const n = placeTotal.value > 0 ? placeTotal.value : items.value.length
  // 屏上确实什么都没有（删空 / 空地点）：读数归零，与空态一致
  const blank = !items.value.length && !hasMore.value && !loading.value
  if (!n || blank) return loading.value ? '—' : '0 张'
  const fromYear = yearOf(placeFrom.value)
  const toYear = yearOf(placeTo.value)
  if (fromYear && toYear) {
    const min = fromYear < toYear ? fromYear : toYear
    const max = fromYear > toYear ? fromYear : toYear
    return `${n} 张 · ${max === min ? max : min + '–' + max}`
  }
  const ys = items.value.map((it) => yearOf(it.day)).filter((y) => y)
  if (!ys.length) return `${n} 张`
  const max = ys.reduce((a, b) => (a > b ? a : b))
  const min = ys.reduce((a, b) => (a < b ? a : b))
  return `${n} 张 · ${max === min ? max : min + '–' + max}`
})

const groups = computed(() => {
  const map = new Map()
  for (const it of items.value) {
    const y = it.day ? String(it.day).slice(0, 4) : '未知'
    if (!map.has(y)) map.set(y, [])
    map.get(y).push(it)
  }
  return Array.from(map.entries()).map(([year, list]) => ({ year, items: list }))
})

/** 密排年份的错位：规则固定（不随机，避免重排抖动） */
function cellSpan(len, i) {
  if (i === 0 && len >= 5) return 'tall'
  if (i === 3 && len >= 6) return 'wide'
  return ''
}

function mapItems(list) {
  return (list || []).map((it) => ({
    id: it.id,
    day: it.day,
    city: it.city,
    url: thumbUrl(it.id),
    filterId: it.filterId || '',
    filterVersion: it.filterVersion || null,
    filterStrength: normalizeStrength(it.filterStrength),
    filterCss: filterCss(it.filterId, it.filterVersion, it.filterStrength)
  }))
}

async function reload() {
  loading.value = true
  errorMsg.value = ''
  moreError.value = false
  cursor.value = ''
  hasMore.value = false
  if (!placeKey.value) {
    // 没有 key：重试多少次都一样，所以不给 pr-error + retry，走空态 + 回列表（见 noKey）
    loading.value = false
    noKey.value = true
    items.value = []
    return
  }
  try {
    await ensureDevice()
    const page = (await api.placePhotos(placeKey.value, '', 30)) || {}
    items.value = mapItems(page.items)
    markFresh(items.value)
    cursor.value = page.nextCursor || ''
    hasMore.value = !!page.hasMore
  } catch (e) {
    errorMsg.value = e.message || '加载失败'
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
    const page = (await api.placePhotos(placeKey.value, cursor.value, 30)) || {}
    const more = mapItems(page.items)
    items.value = items.value.concat(more)
    markFresh(more)   // 只让新一批淡入，前面已经看过的保持不动
    cursor.value = page.nextCursor || ''
    hasMore.value = !!page.hasMore
  } catch (e) {
    // 分页失败不写 errorMsg —— 已加载的照片不能被整页错误顶掉。
    // 屏上有内容：底部给一行「加载失败，点击重试」；屏上本来就空（唯一可能：上一页被删光）才落整页错误态。
    if (!items.value.length) {
      errorMsg.value = e.message || '加载失败'
    } else {
      moreError.value = true
    }
  } finally {
    loading.value = false
  }
}

/** 触底自动加载：分页失败后不再自动重试（否则滚到底会反复抖动），改由用户点底部那一行重试 */
function onReachBottom() {
  if (moreError.value) return
  loadMore()
}

onLoad((options) => {
  const o = options || {}
  placeKey.value = safeDecode(o.key)
  const fromQuery = safeDecode(o.label)
  // 未知桶：label 走「未知地点」，不显示 __unknown__
  placeLabel.value =
    fromQuery || (placeKey.value === '__unknown__' ? '未知地点' : placeKey.value) || '地点'
  // 列表页带来的真实口径（缺 key / 缺字段时各自兜底成 0 与 ''，抬头会自动退化回 items 推导）
  const c = Number(safeDecode(o.count))
  placeTotal.value = Number.isFinite(c) && c > 0 ? Math.floor(c) : 0
  placeFrom.value = safeDecode(o.from)
  placeTo.value = safeDecode(o.to)
  reload()
})

/* ---------------- 大图 ---------------- */
const viewerOn = ref(false)
const viewerUrl = ref('')
const viewerCss = ref('')
const viewerYear = ref('')
const viewerMeta = ref('')
const viewerId = ref(0)
const viewerFrom = ref(null)

async function open(item) {
  viewerId.value = item.id
  viewerUrl.value = item.url
  viewerCss.value = item.filterCss || ''
  viewerYear.value = `${item.day ? String(item.day).slice(0, 4) : ''}年${humanDay(item.day)}`
  viewerMeta.value = item.city || placeLabel.value || '未知地点'
  viewerFrom.value = await rectOf('#pv-' + item.id)
  viewerOn.value = true
}

/* ---------------- 单张改风格（查看器 #foot 的「风格」入口） ---------------- */
const {
  sheetOn,
  sheetId,
  sheetSrc,
  sheetFilterId,
  sheetFilterVersion,
  sheetFilterStrength,
  sheetPreviewCss,
  openFilterSheet,
  closeFilterSheet,
  onFilterPreview,
  onFilterSaved
} = usePhotoFilterSheet(applyFilter)

/** 抽屉开着且已有草稿预览：上方大图用草稿 css（'' = 草稿是原片）；否则照旧用 viewerCss */
const viewerFilterCss = computed(() =>
  sheetOn.value && sheetPreviewCss.value !== null ? sheetPreviewCss.value : viewerCss.value
)

function openFilter() {
  openFilterSheet(items.value.find((it) => it.id === viewerId.value))
}

/** 换完风格只改本地这一条（当前页数组 + 查看器当前对象），不整页重拉 */
function applyFilter(id, filterId, filterVersion, filterStrength) {
  const css = filterCss(filterId, filterVersion, filterStrength)
  const patch = (it) => {
    if (it && it.id === id) {
      it.filterId = filterId
      it.filterVersion = filterVersion
      it.filterStrength = filterStrength
      it.filterCss = css
    }
  }
  items.value.forEach(patch)
  if (viewerId.value === id) viewerCss.value = css
}

async function deleteCurrent() {
  const ok = await confirmDeletePhoto(viewerId.value)
  if (!ok) return
  viewerOn.value = false
  items.value = items.value.filter((it) => it.id !== viewerId.value)
  // 抬头用的是列表页传来的总张数，删掉一张要同步减一（章节张数仍由 items 推导）
  if (placeTotal.value > 0) placeTotal.value -= 1
  // 章节与张数都由 items 推导：删空的那一章自动消失，抬头张数跟着变，不整页崩
  if (!items.value.length && hasMore.value) {
    // 这一页被删空了但后面还有 —— 直接接上下一页，别让人误以为这个地点空了
    await loadMore()
  }
}

function back() {
  // 优先原路返回（从地点列表进来的就回列表）；直接打开/刷新时页面栈只有 1 层，
  // H5 上 navigateBack 会静默无效（连 fail 都不触发）→ 显式 redirectTo 兜底到地点列表
  let stackLen = 0
  try {
    stackLen = (typeof getCurrentPages === 'function' && getCurrentPages() && getCurrentPages().length) || 0
  } catch (e) {
    stackLen = 0
  }
  if (stackLen > 1) {
    uni.navigateBack({ fail: () => uni.redirectTo({ url: '/pages/place/index' }) })
  } else {
    uni.redirectTo({ url: '/pages/place/index' })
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
/* 张数 · 年份 = 读数，走等宽 */
.legend-num {
  @include quantity;
  font-size: 11px;
  line-height: 1.4;
  font-weight: 500;
  letter-spacing: 0.14em;
  color: $z7;
  white-space: nowrap;
}
.legend {
  @include legend;
  color: $z7;
  white-space: nowrap;
}
.title {
  display: block;
  margin-top: 14px;
  font-size: 24px;
  line-height: 1.2;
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
.empty-btn {
  display: inline-block;
  margin-top: 18px;
  padding: 13px 28px;
  line-height: 1.3;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z10;
  background-color: $mag;
  @include press(0.97);
}

/* ---------------- 按年翻：章节 ---------------- */
.tl {
  flex: 1;
  min-height: 0;   /* 纵向 flex 子项默认 min-height:auto 会被内容撑开，必须显式归零才能内部滚动 */
  padding: 0 $gutter;
  box-sizing: border-box;
}
.chapter {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding-top: 26px;
}
.ch-year {
  @include quantity;
  font-size: 40px;
  line-height: 1;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: $z10;

  &.unknown {
    font-size: 26px;
  }
}
.ch-meta {
  @include quantity;
  font-size: 12px;
  line-height: 1;
  color: $z7;
  white-space: nowrap;
}
.ch-rule {
  height: 1px;
  background-color: $z4;
  margin-top: 10px;
}

/* 稀疏年份：大张印样（像真印出来的一张纸） */
.plates {
  display: grid;
  gap: 2px;
  margin-top: 10px;
}
.plates.one {
  grid-template-columns: 1fr;
}
.plates.two {
  grid-template-columns: repeat(2, 1fr);
}
.plate {
  background-color: $paper;
  padding: 4px 4px 0;
  @include paper-fiber;
  @include press(0.995);
}
.plate-win {
  overflow: hidden;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $rule-paper;
}
.plates.one .plate-win {
  height: 232px;
}
.plates.two .plate-win {
  aspect-ratio: 3 / 4;
}
.plate-img {
  width: 100%;
  height: 100%;
}
.plate-cap {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 4px 9px;
}
.plate-date {
  @include quantity;
  flex: 0 0 auto;
  font-size: 13px;
  font-weight: 600;
  color: $ink;
}
.plate-city {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 11.5px;
  color: $ink-dim;
  text-align: right;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 密排年份：3 列接触印相 */
.grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-auto-flow: dense;
  gap: 2px;
  margin-top: 10px;
}
.cell {
  position: relative;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  background-color: $z3;

  &.tall {
    grid-row: span 2;
    aspect-ratio: auto;
  }
  &.wide {
    grid-column: span 2;
    aspect-ratio: 2 / 1;
  }
}
.cell-img {
  width: 100%;
  height: 100%;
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
/* 分页失败的重试：还是那一行小字，只是整行可点并撑到 44px 点按区（16+14 + 11*1.3 ≈ 44.3px） */
.end-retry {
  padding: 16px 0 14px;
  line-height: 1.3;
  color: $z9;
  @include press(0.96);
}

/* 年份组：落纸（逐组 60ms） */
.settle-anim {
  animation: pr-settle 320ms $ease-settle both;
}
/* 新到的一批：逐张落纸（延迟由 inline animation-delay 给） */
.fresh {
  animation: pr-settle 320ms $ease-settle both;
}

/* ---------------- 大图脚下 ---------------- */
.viewer-foot {
  padding: 0 $gutter 28px;
}
.vf-rec {
  display: flex;
  align-items: stretch;
  background-color: $paper;
  @include paper-fiber;
}
.vf-cell {
  padding: 9px 12px;
}
.vf-cell-meta {
  flex: 1 1 auto;
  border-left: 1px solid $rule-paper;
}
.vf-year {
  @include quantity;
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: $ink;
}
.vf-meta {
  @include quantity;
  display: block;
  font-size: 12px;
  color: $ink-dim;
}
.viewer-del {
  display: inline-block;
  margin-top: 12px;
  /* padding 撑到 44px 点按区（14*2 + 13*1.3 ≈ 44.9px）；不用 min-height —— inline-block 是 content-box，会被算成 44+padding */
  padding: 14px 0;
  line-height: 1.3;
  font-size: 13px;
  letter-spacing: 0.02em;
  color: $sig;
  border-bottom: 1px solid rgba(255, 107, 94, 0.5);
  @include press(0.96);
}

/* 「风格」= 行动，用洋红（与删除的信号红区分开）；点按区同样撑到 44px */
.viewer-filt {
  display: inline-block;
  margin-top: 12px;
  margin-left: 18px;
  padding: 14px 0;
  line-height: 1.3;
  font-size: 13px;
  letter-spacing: 0.02em;
  color: $mag-hi;
  border-bottom: 1px solid rgba(255, 61, 154, 0.5);
  @include press(0.96);
}

@include reduce-motion {
  .settle-anim,
  .fresh {
    animation: none;
  }
}
</style>
