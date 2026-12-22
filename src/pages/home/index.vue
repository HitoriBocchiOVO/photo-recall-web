<template>
  <view class="page">
    <!-- 抬头：极短 —— 一行标记、一句问候、一行读数 -->
    <view class="head">
      <view class="head-rule"></view>
      <view class="head-top">
        <text class="legend">照片时间胶囊</text>
        <text class="legend">{{ todayLabel }} · {{ weekdayLabel }}</text>
      </view>
      <text class="greet">{{ greeting }}</text>
      <text class="stat" v-if="rollTotal > 0">你有 {{ rollTotal }} 张照片在这里，最早的是 {{ oldestYear }} 年</text>
      <text class="stat" v-else-if="!loading">还没有照片，导几张进来这里就热闹了</text>
    </view>

    <!-- 加载：排线（还在曝光），不是灰块 -->
    <view v-if="loading" class="sk-wrap">
      <view class="sk sk-line" style="width: 44%"></view>
      <view class="sk sk-print"></view>
      <view class="sk sk-line" style="width: 24%"></view>
      <view class="sk-row">
        <view class="sk sk-mini" v-for="n in 4" :key="'sk' + n"></view>
      </view>
    </view>

    <view v-else-if="errorMsg" class="err-wrap">
      <pr-error :msg="errorMsg" @retry="load" />
    </view>

    <template v-else>
      <!-- 首屏：一张主印样。标题只一行，照片占满宽度 -->
      <view class="hero-head">
        <text class="hero-title">{{ heroTitle }}</text>
        <text class="hero-more" v-if="cards.length > 1" @tap="goMemory">再看 {{ cards.length - 1 }} 张 ›</text>
      </view>

      <view class="print hero" v-if="cards.length" @tap="openViewer(0)">
        <view class="win" id="pv-h">
          <pr-image class="win-img" :src="cards[0].url" :filter="cards[0].filterCss" mode="aspectFill" />
          <view class="win-sheen"></view>
        </view>
        <view class="rec">
          <text class="rec-year">{{ yearOf(cards[0].day) }}</text>
          <text class="rec-where">{{ humanDay(cards[0].day) }} · {{ cards[0].city || '未知地点' }}</text>
          <text class="rec-ago">{{ agoText(cards[0].day) }}</text>
        </view>
      </view>

      <!-- 空态：空白印相（虚线 = 还没交付的一格） -->
      <view class="print empty-card" v-else @tap="goImport">
        <view class="win win-blank">
          <view class="plus plus-h"></view>
          <view class="plus plus-v"></view>
        </view>
        <view class="empty-body">
          <text class="empty-title">你的第一张回忆，还差一次导入</text>
          <text class="empty-sub">只上传缩略图，不占你多少流量</text>
          <view class="empty-btn">选照片</view>
        </view>
      </view>

      <!-- 很久没看了：一条底片，带齿孔与帧号；入口只在这里 -->
      <template v-if="oldOnes.length">
        <view class="sec">
          <view class="sec-rule"></view>
          <view class="sec-head">
            <text class="sec-title">很久没看了</text>
            <text class="sec-more" @tap="goTimeline">按年翻 ›</text>
          </view>
        </view>
        <scroll-view class="film" scroll-x :show-scrollbar="false">
          <view class="film-inner">
            <view class="perf"></view>
            <view class="frames">
              <view class="frame" v-for="(p, i) in oldOnes" :key="p.id" @tap="openViewer(i + 1)">
                <view class="frame-win" :id="'pv-t' + i">
                  <pr-image class="frame-img" :src="p.url" :filter="p.filterCss" mode="aspectFill" />
                </view>
                <view class="frame-meta">
                  <text class="frame-no">{{ pad2(i + 1) }}</text>
                  <text class="frame-yr">{{ yearOf(p.day) }}</text>
                </view>
              </view>
            </view>
            <view class="perf"></view>
          </view>
        </scroll-view>
      </template>
    </template>

    <tab-bar current="home" />

    <pr-viewer :show="viewerOn" :src="viewerUrl" :filter="viewerFilterCss" :from="viewerFrom" @close="closeViewer">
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
          <text class="vf-del" @tap.stop="deleteCurrent">删除这张</text>
          <text class="vf-filt" @tap.stop="openFilter">风格</text>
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

    <!-- 那年今日：每日一次，弹不弹由服务端 Redis 占位决定 -->
    <pr-recall-popup
      :show="popup.show"
      :years-ago="popup.yearsAgo"
      :city="popup.city"
      :count="popup.count"
      @close="popup.show = false"
      @view="onPopupView"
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
import PrRecallPopup from '@/components/pr-recall-popup.vue'
import PrError from '@/components/pr-error.vue'
import { api, thumbUrl, ensureDevice, confirmDeletePhoto } from '@/api'
import { rectOf } from '@/utils/flip'
import { filterCss, normalizeStrength } from '@/utils/filters'
import { usePhotoFilterSheet } from '@/utils/photoFilter'

/**
 * 首页：只回答"今天看什么"和"我有什么"。
 * r2：首屏就是一张印样 —— 照片占满宽度、纸边收窄、记录条只留看得懂的三项；
 * 下面是一条"很久没看了"的底片（齿孔 + 帧号），全页只有一个去时间线的入口。
 */
const loading = ref(true)
const errorMsg = ref('')
const empty = ref(false)
const fallbackDay = ref('')
const yearsAgo = ref(0)
const cards = ref([])
const oldOnes = ref([])
const total = ref(0)
const rollTotal = ref(0)
const oldestYear = ref('')

const now = new Date()
const todayLabel = `${now.getMonth() + 1}月${now.getDate()}日`
const weekdayLabel = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][now.getDay()]

const greeting = computed(() => {
  const h = now.getHours()
  if (h < 6) return '这么晚还没睡'
  if (h < 11) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  if (h < 23) return '晚上好'
  return '夜深了'
})

function yearOf(day) {
  return day ? day.slice(0, 4) : ''
}
function humanDay(day) {
  if (!day) return ''
  const [, m, d] = day.split('-')
  return `${Number(m)}月${Number(d)}日`
}
function pad2(n) {
  return n < 10 ? '0' + n : '' + n
}

/** 距今：只写到"几年"这一层，人能一眼读懂（r2 去掉了 1/3 档的怪写法） */
function agoText(day) {
  if (!day) return ''
  const y = Number(day.slice(0, 4))
  const back = now.getFullYear() - y
  if (back <= 0) return '今年'
  return `${back} 年前`
}

/** 首屏那一行短标题：今天没拍就直说换到了哪天 */
const heroTitle = computed(() => {
  if (empty.value && fallbackDay.value) return `今天没拍，给你看 ${humanDay(fallbackDay.value)}`
  if (yearsAgo.value > 0) return `${yearsAgo.value} 年前的今天`
  return '今天'
})

/** 时间线全量拉取（每页 60，跟着 nextCursor 翻到底）——「很久没看了」要展示全部照片，不再截 8 张。 */
async function fetchAllTimeline() {
  const all = []
  let cursor = ''
  for (let page = 0; page < 200; page++) {
    const resp = await api.timeline(cursor, 60)
    const items = resp.items || []
    all.push(...items)
    if (!resp.hasMore || !resp.nextCursor) break
    cursor = resp.nextCursor
  }
  return all
}

async function load() {
  loading.value = true
  errorMsg.value = ''
  try {
    await ensureDevice()
    const [mem, yearsResp, tlItems] = await Promise.all([
      api.memoryToday(),
      api.years(),
      fetchAllTimeline()
    ])
    empty.value = !!mem.empty
    fallbackDay.value = mem.fallbackDay || ''
    yearsAgo.value = mem.yearsAgo || 0
    cards.value = (mem.items || []).map((it) => ({
      id: it.id,
      day: it.day,
      city: it.city,
      url: thumbUrl(it.id),
      filterId: it.filterId || '',
      filterVersion: it.filterVersion || null,
      filterStrength: normalizeStrength(it.filterStrength),
      filterCss: filterCss(it.filterId, it.filterVersion, it.filterStrength)
    }))

    total.value = yearsResp.total || 0
    rollTo(total.value)
    const ys = yearsResp.years || []
    oldestYear.value = ys.length ? ys[ys.length - 1].year : ''

    // "很久没看了"：全部照片（跳过回忆里已出现的那张），按时间线倒序整条底片都铺出来
    const firstId = cards.value.length ? cards.value[0].id : null
    oldOnes.value = tlItems
      .filter((it) => it.id !== firstId)
      .map((it) => ({
        id: it.id,
        day: it.day,
        url: thumbUrl(it.id),
        filterId: it.filterId || '',
        filterVersion: it.filterVersion || null,
        filterStrength: normalizeStrength(it.filterStrength),
        filterCss: filterCss(it.filterId, it.filterVersion, it.filterStrength)
      }))
  } catch (e) {
    errorMsg.value = e.message
  } finally {
    loading.value = false
  }
}

/** 数字滚动：600ms 缓出。只在数字变大时跑，返回页面不重复拨动。 */
function rollTo(target) {
  if (target <= rollTotal.value) {
    rollTotal.value = target
    return
  }
  const from = rollTotal.value
  const start = Date.now()
  const dur = 600
  const tick = () => {
    const p = Math.min(1, (Date.now() - start) / dur)
    const eased = 1 - Math.pow(1 - p, 3)
    rollTotal.value = Math.round(from + (target - from) * eased)
    if (p < 1) setTimeout(tick, 16)
  }
  tick()
}

/* ---------------- 那年今日（每日一次的回忆弹窗） ---------------- */
/** 弹窗状态：show=false 时组件不渲染任何东西 */
const popup = ref({ show: false, yearsAgo: 0, city: '', count: 0 })

/** 本地日 YYYY-MM-DD：本地标记用它比较，跨天自然失效 */
function localYmd() {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** 心跳（fire-and-forget）：刷新 last_open，失败不影响首页 */
function heartbeatSilent() {
  api.heartbeat().catch(() => {})
}

/**
 * 弹窗占位：本地当天没试过才问服务端，服务端 Redis 说了算（同一天第二次必然是 show=false）。
 * 拿到响应就记本地标记 —— 当天不再请求、也不再弹；网络失败不记，下次进首页可重试。
 */
async function maybeShowRecallPopup() {
  const ymd = localYmd()
  if (uni.getStorageSync('pr_recall_popup_day') === ymd) return
  try {
    const d = await api.claimRecallPopup()
    uni.setStorageSync('pr_recall_popup_day', ymd)
    if (d && d.show) {
      popup.value = { show: true, yearsAgo: d.yearsAgo || 0, city: d.city || '', count: d.count || 0 }
    }
  } catch (e) {
    /* 网络失败不记 flag，下次进首页可重试 */
  }
}

function onPopupView() {
  popup.value.show = false
  uni.redirectTo({ url: '/pages/memory/index' })
}

onShow(() => {
  load()
  heartbeatSilent()
  maybeShowRecallPopup()
})

/* ---------------- 大图 ---------------- */
const viewerOn = ref(false)
const viewerUrl = ref('')
const viewerCss = ref('')
const viewerYear = ref('')
const viewerMeta = ref('')
const viewerIdx = ref(-1)
const viewerId = ref(0)
/** 缩略图在屏幕上的位置：给 <pr-viewer> 做原位放大/缩回的起点 */
const viewerFrom = ref(null)

async function openViewer(i) {
  viewerIdx.value = i
  const list = cards.value.concat(oldOnes.value)
  const item = list[i]
  if (!item) return
  viewerId.value = item.id
  viewerUrl.value = item.url
  viewerCss.value = item.filterCss || ''
  viewerYear.value = `${yearOf(item.day)}年${humanDay(item.day)}`
  viewerMeta.value = item.city || '未知地点'
  // i=0 是大印样；其余来自"很久没看了"底片条（顺序与 oldOnes 一致）
  viewerFrom.value = await rectOf(i === 0 ? '#pv-h' : '#pv-t' + (i - 1))
  viewerOn.value = true
}
function closeViewer() {
  viewerOn.value = false
}

/* ---------------- 单张改风格（查看器 #foot 的「风格」入口） ---------------- */
function currentViewerItem() {
  return cards.value.concat(oldOnes.value)[viewerIdx.value]
}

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
  openFilterSheet(currentViewerItem())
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
  cards.value.forEach(patch)
  oldOnes.value.forEach(patch)
  if (viewerId.value === id) viewerCss.value = css
}

async function deleteCurrent() {
  const list = cards.value.concat(oldOnes.value)
  const item = list[viewerIdx.value]
  if (!item) return
  const ok = await confirmDeletePhoto(item.id)
  if (!ok) return
  viewerOn.value = false
  cards.value = cards.value.filter((c) => c.id !== item.id)
  oldOnes.value = oldOnes.value.filter((c) => c.id !== item.id)
  load()   // 首页数据是聚合出来的，删完整体重拉一次最稳
}

function goMemory() {
  uni.redirectTo({ url: '/pages/memory/index' })
}
function goTimeline() {
  uni.redirectTo({ url: '/pages/timeline/index' })
}
function goImport() {
  uni.navigateTo({ url: '/pages/import/index' })
}
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background-color: $field;
  /* 右上角一点安全灯的光，只在第一屏 —— 氛围，不铺红 */
  @include safelight(82%, 0%, 58%);
  background-size: 100% 380px;
  background-repeat: no-repeat;
  padding-bottom: 96px;
  box-sizing: border-box;
}

/* ---------------- 抬头（极短） ---------------- */
.head {
  padding: 30px $gutter 0;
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
.greet {
  display: block;
  margin-top: 14px;
  font-size: 25px;
  line-height: 1.15;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: $z10;
}
.stat {
  display: block;
  margin-top: 7px;
  font-size: 12.5px;
  line-height: 1.6;
  color: $text-mid;
}

/* ---------------- 首屏标题行 ---------------- */
.hero-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 22px $gutter 0;
}
.hero-title {
  font-size: 18px;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z10;
}
.hero-more {
  flex: 0 0 auto;
  @include quantity;
  font-size: 11.5px;
  color: $z7;
  @include press(0.96);
}

/* ---------------- 主印样：几乎贴边，纸边收窄 --------------- */
.print {
  margin: 10px 12px 0;
  background-color: $paper;
  padding: 5px 5px 0;
  @include paper-fiber;
}
.win {
  position: relative;
  overflow: hidden;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $rule-paper;
}
.hero {
  @include settle(0);
  @include press(0.995);
}
.hero .win {
  height: 50vh;
  min-height: 300px;
}
.win-img {
  width: 100%;
  height: 100%;
}
/* 照片上的那层细边 + 一点点暗角：让它像一张真印出来的纸 */
.win-sheen {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  pointer-events: none;
  box-shadow:
    inset 0 0 0 1px rgba(20, 23, 25, 0.3),
    inset 0 -50px 60px -50px rgba(0, 0, 0, 0.4);
}

/* 记录条：只留三项 —— 年份 / 日期·地点 / 距今。照片显影之后被写出来 */
.rec {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 10px 6px 11px;
  @include wipe(0, 220ms);
}
.rec-year {
  flex: 0 0 auto;
  @include quantity;
  font-size: 21px;
  line-height: 1;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: $ink;
}
.rec-where {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12.5px;
  line-height: 1.3;
  color: $ink-dim;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rec-ago {
  flex: 0 0 auto;
  @include quantity;
  font-size: 11.5px;
  line-height: 1.3;
  color: $ink-dim;
}

/* ---------------- 空态：空白印相 ---------------- */
.empty-card {
  padding-bottom: 6px;
  @include press(0.994);
}
.win-blank {
  height: 44vh;
  min-height: 260px;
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
  padding: 16px 8px 10px;
}
.empty-title {
  display: block;
  font-size: 16px;
  line-height: 1.35;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $ink;
}
.empty-sub {
  display: block;
  margin-top: 6px;
  font-size: 12px;
  color: $ink-dim;
}
.empty-btn {
  display: inline-block;
  margin-top: 16px;
  padding: 12px 28px;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z10;
  background-color: $mag;
  @include press(0.97);
}

/* ---------------- 很久没看了：一条底片 ---------------- */
.sec {
  padding: 26px $gutter 0;
}
.sec-rule {
  height: 1px;
  background-color: $z4;
}
.sec-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding-top: 11px;
}
.sec-title {
  font-size: 17px;
  line-height: 1.2;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z10;
}
.sec-more {
  @include quantity;
  font-size: 11.5px;
  color: $z7;
  @include press(0.96);
}

.film {
  white-space: nowrap;
  margin-top: 12px;
  padding-left: 12px;
}
.film-inner {
  display: inline-flex;
  flex-direction: column;
  min-width: 100%;
  background-color: #0f1113;
  box-shadow: inset 0 0 0 1px $z4;
  @include settle(1);
}
.perf {
  width: 100%;
  @include film-perf(12px, 18px);
}
.frames {
  display: flex;
  gap: 4px;
  padding: 0 6px;
}
.frame {
  flex: 0 0 auto;
  width: 104px;
  @include press(0.97);
}
.frame-win {
  width: 104px;
  height: 128px;
  overflow: hidden;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px rgba(7, 8, 10, 0.7);
}
.frame-img {
  width: 100%;
  height: 100%;
}
.frame-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 2px 5px;
}
.frame-no,
.frame-yr {
  @include quantity;
  font-size: 11px;
  line-height: 1;
}
.frame-no {
  color: $z7;
}
.frame-yr {
  color: $z7;
}

/* ---------------- 骨架（排线） ---------------- */
.sk-wrap {
  padding: 22px $gutter 0;
}
.sk {
  @include hatch-skeleton;
}
.sk-line {
  height: 12px;
  margin-top: 14px;
}
.sk-print {
  height: 50vh;
  min-height: 300px;
  margin-top: 14px;
}
.sk-row {
  display: flex;
  gap: 6px;
  margin-top: 16px;
}
.sk-mini {
  flex: 0 0 104px;
  width: 104px;
  height: 128px;
}

.err-wrap {
  padding: 0 $gutter;
}

/* ---------------- 大图脚下的记录条 ---------------- */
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
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: $ink;
  display: block;
}
.vf-meta {
  @include quantity;
  font-size: 12px;
  color: $ink-dim;
  display: block;
}
.vf-del {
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
.vf-filt {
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
  .hero,
  .film-inner,
  .rec {
    animation: none;
  }
}
</style>
