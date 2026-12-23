<template>
  <view class="page">
    <view class="head">
      <view class="head-rule"></view>
      <view class="head-top">
        <text class="legend">{{ total }} 张{{ years.length ? ' · ' + oldestYear + ' 至今' : '' }}</text>
        <text class="legend">{{ yearNow }}</text>
      </view>
      <view class="head-row">
        <text class="title">你的过去</text>
        <view class="import-btn" @tap="goImport">导入照片</view>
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
        <text class="empty-title">这里会是你的过去</text>
        <text class="empty-sub">导入之后，按年往下翻</text>
        <view class="empty-btn" @tap="goImport">选照片</view>
      </view>
    </view>

    <scroll-view
      v-else
      class="tl"
      scroll-y
      :show-scrollbar="false"
      @scrolltolower="loadMore"
    >
      <view v-for="(g, gi) in groups" :key="g.year" class="group settle-anim" :style="{ animationDelay: gi * 60 + 'ms' }">
        <!-- 年份 = 章节：大号年份 + 口径清楚的卷标（张数 · 距今） -->
        <view class="chapter">
          <text class="ch-year" :class="{ unknown: g.year === '未知' }">{{ g.year }}</text>
          <text class="ch-meta">{{ g.items.length }} 张{{ g.year !== '未知' ? ' · ' + agoOf(g.year) : '' }}</text>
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
              <text class="plate-city">{{ item.city || '未知地点' }}</text>
            </view>
          </view>
        </view>

        <!-- 密排年份：3 列接触印相，真正铺满 -->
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
        <text class="end-t">{{ hasMore ? '上滑加载更多' : '这已经是最后一张了' }}</text>
      </view>
    </scroll-view>

    <tab-bar current="timeline" />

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
          <text class="viewer-share" @tap.stop="openShare">分享</text>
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

    <!-- 分享浮层（z-index 130，压在 pr-viewer 之上）：合成卡片 + 复制只读链接 -->
    <pr-share-sheet
      :show="shareOn"
      :photo-id="shareItem.id"
      :photo-url="shareItem.url"
      :day="shareItem.day"
      :city="shareItem.city"
      :filter-id="shareItem.filterId"
      :filter-version="shareItem.filterVersion"
      :filter-strength="shareItem.filterStrength"
      @close="shareOn = false"
    />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import TabBar from '@/components/tab-bar.vue'
import PrImage from '@/components/pr-image.vue'
import PrViewer from '@/components/pr-viewer.vue'
import PrFilterSheet from '@/components/pr-filter-sheet.vue'
import PrShareSheet from '@/components/pr-share-sheet.vue'
import PrError from '@/components/pr-error.vue'
import { api, thumbUrl, ensureDevice, confirmDeletePhoto } from '@/api'
import { rectOf } from '@/utils/flip'
import { filterCss, normalizeStrength } from '@/utils/filters'
import { usePhotoFilterSheet } from '@/utils/photoFilter'

/**
 * P2 时间线：按年翻自己的过去，游标分页（不是 offset）。
 * 真实数据来自 /api/timeline，按 shotDay 在客户端分组到年份。
 *
 * r2：每一年是一章 —— 大号年份 + 一行口径清楚的卷标（张数 · 距今）；
 * 只有 1–2 张的年份给大张印样 + 日期标签（把行铺满，不留两列空），
 * 张数多的年份才用 3 列密排的接触印相。导入照片是本页唯一的洋红动作。
 */
const loading = ref(true)
const errorMsg = ref('')
const items = ref([])
const years = ref([])
const total = ref(0)
const cursor = ref('')
const hasMore = ref(false)
/** 新到的一批照片 id → 批内序号：用来做逐张 stagger 入场（E3） */
const freshIdx = ref(new Map())
let freshTimer = null

const yearNow = new Date().getFullYear()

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

const oldestYear = computed(() => (years.value.length ? years.value[years.value.length - 1].year : ''))

/** 距今口径：往回几年就写几年（不再用 −1 这种只有作者懂的数） */
function agoOf(year) {
  if (year === '未知') return ''
  const back = yearNow - Number(year)
  if (back <= 0) return '今年'
  return `${back} 年前`
}

function humanDay(day) {
  if (!day) return ''
  const [, m, d] = day.split('-')
  return `${Number(m)}月${Number(d)}日`
}

const groups = computed(() => {
  const map = new Map()
  for (const it of items.value) {
    const y = it.day ? it.day.slice(0, 4) : '未知'
    if (!map.has(y)) map.set(y, [])
    map.get(y).push(it)
  }
  return Array.from(map.entries()).map(([year, list]) => ({ year, items: list }))
})

/** 密排年份的错位：给接触印相一点呼吸，规则固定（不随机，避免重排抖动） */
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
  cursor.value = ''
  try {
    await ensureDevice()
    const [yearsResp, page] = await Promise.all([api.years(), api.timeline('', 30)])
    years.value = yearsResp.years || []
    total.value = yearsResp.total || 0
    items.value = mapItems(page.items)
    markFresh(items.value)
    cursor.value = page.nextCursor || ''
    hasMore.value = !!page.hasMore
  } catch (e) {
    errorMsg.value = e.message
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  if (!hasMore.value || !cursor.value || loading.value) return
  loading.value = true
  try {
    const page = await api.timeline(cursor.value, 30)
    const more = mapItems(page.items)
    items.value = items.value.concat(more)
    markFresh(more)   // 只让新一批淡入，前面已经看过的保持不动
    cursor.value = page.nextCursor || ''
    hasMore.value = !!page.hasMore
  } catch (e) {
    errorMsg.value = e.message
  } finally {
    loading.value = false
  }
}

onShow(reload)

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
  viewerYear.value = `${item.day ? item.day.slice(0, 4) : ''}年${humanDay(item.day)}`
  viewerMeta.value = item.city || '未知地点'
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

/* ---------------- 分享（查看器 #foot 的「分享」入口 → pr-share-sheet） ---------------- */
const shareOn = ref(false)
/** 打开浮层时的快照：查看器当前那张的数据（photoId / 带令牌的 thumb 地址 / day / city / 风格三字段） */
const shareItem = ref({
  id: 0,
  url: '',
  day: '',
  city: '',
  filterId: '',
  filterVersion: null,
  filterStrength: 100
})

function openShare() {
  const it = items.value.find((x) => x.id === viewerId.value)
  if (!it) return
  shareItem.value = {
    id: it.id,
    url: it.url,
    day: it.day || '',
    city: it.city || '',
    filterId: it.filterId || '',
    filterVersion: it.filterVersion || null,
    filterStrength: normalizeStrength(it.filterStrength)
  }
  shareOn.value = true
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
  total.value = Math.max(total.value - 1, 0)
  // 年份计数也变了，重新拉一次最省事（数据量小）
  try {
    const r = await api.years()
    years.value = r.years || []
    total.value = r.total || 0
  } catch (e) { /* 计数刷新失败不影响已删除的事实 */ }
}

function goImport() {
  uni.navigateTo({ url: '/pages/import/index' })
}
</script>

<style scoped lang="scss">
.page {
  /* 必须定死高度让 scroll-view 自己滚：min-height 会让内容把容器撑高、scrolltolower 永不触发（E3 实测踩到） */
  height: 100vh;
  overflow: hidden;
  background-color: $field;
  display: flex;
  flex-direction: column;
  padding-bottom: 64px;
  box-sizing: border-box;
}

/* ---------------- 抬头 ---------------- */
.head {
  padding: 30px $gutter 14px;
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
.head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
}
.title {
  display: block;
  font-size: 28px;
  line-height: 1.1;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: $z10;
}
/* 本页唯一的洋红动作 */
.import-btn {
  flex: 0 0 auto;
  min-height: 44px;
  padding: 0 18px;
  display: flex;
  align-items: center;
  background-color: $mag;
  color: $z10;
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);
  @include press(0.96);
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

/* 年份组：落纸（逐组 60ms） */
.settle-anim {
  animation: pr-settle 320ms $ease-settle both;
}
/* 新到的一批：逐张落纸（延迟由 inline animation-delay 给） */
.fresh {
  animation: pr-settle 320ms $ease-settle both;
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
  color: $text-mid;
}
.empty-btn {
  display: inline-block;
  margin-top: 18px;
  padding: 12px 28px;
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
  padding: 26px 0 16px;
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
  padding: 9px 0;
  font-size: 13px;
  letter-spacing: 0.02em;
  color: $sig;
  border-bottom: 1px solid rgba(255, 107, 94, 0.5);
  @include press(0.96);
}

/* 「风格」= 行动，用洋红（与删除的信号红区分开） */
.viewer-filt {
  display: inline-block;
  margin-top: 12px;
  margin-left: 18px;
  padding: 9px 0;
  font-size: 13px;
  letter-spacing: 0.02em;
  color: $mag-hi;
  border-bottom: 1px solid rgba(255, 61, 154, 0.5);
  @include press(0.96);
}

/* 「分享」与「风格」同一族（都是行动 → 洋红），字号与间距一致，三个入口才排得下同一行 */
.viewer-share {
  display: inline-block;
  margin-top: 12px;
  margin-left: 18px;
  padding: 9px 0;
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
