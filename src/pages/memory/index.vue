<template>
  <view class="page">
    <view class="head">
      <view class="head-top">
        <view class="back" @tap="goHome">
          <view class="chev"></view>
          <text class="back-t">首页</text>
        </view>
        <text class="legend">{{ todayLabel }}</text>
      </view>
      <text class="hero">{{ heroText }}</text>
      <text class="sub" v-if="empty && fallbackDay">翻到最近的 {{ humanDay(fallbackDay) }}</text>
    </view>

    <view v-if="loading" class="sk-wrap">
      <view class="sk sk-card"></view>
      <text class="sk-t">正在翻你的旧照片…</text>
    </view>

    <view v-else-if="errorMsg" class="err-wrap">
      <pr-error :msg="errorMsg" @retry="load" />
    </view>

    <template v-else>
      <template v-if="cards.length">
        <scroll-view
          class="rail"
          scroll-x
          :show-scrollbar="false"
          @scroll="onRailScroll"
        >
          <view class="rail-inner">
            <view class="card" v-for="(c, i) in cards" :key="c.id" @tap="openViewer(i)">
              <view class="card-win" :id="'pv-c' + i">
                <view class="card-photo-wrap" :style="{ transform: 'translateX(' + parallaxX(i) + 'px)' }">
                  <pr-image class="card-photo" :src="c.url" :filter="c.filterCss" mode="aspectFill" />
                </view>
                <view class="card-dim" :style="{ opacity: dimOf(i) }"></view>
              </view>
              <view class="card-rec">
                <text class="rec-year">{{ yearOf(c.day) }}</text>
                <text class="rec-where">{{ humanDay(c.day) }}{{ c.city ? ' · ' + c.city : '' }}</text>
              </view>
            </view>
          </view>
        </scroll-view>

        <!-- 指示点 = 一排底片框，框里是帧号 -->
        <view class="dots" v-if="cards.length > 1">
          <view
            class="fdot"
            :class="{ on: activeIdx === i }"
            v-for="(c, i) in cards"
            :key="'d' + i"
          >
            <text class="fdot-n">{{ i + 1 }}</text>
          </view>
        </view>

        <view class="foot">
          <text class="say">{{ sayLine }}</text>
          <text class="hint">横着翻 · 点开能看大图</text>
        </view>
      </template>

      <!-- 这天真的什么都没有：给一张空白印相 -->
      <view class="empty" v-else>
        <view class="blank-print">
          <view class="plus plus-h"></view>
          <view class="plus plus-v"></view>
        </view>
        <text class="empty-t">这天没留下照片，也没有更近的一天</text>
        <view class="empty-btn" @tap="goImport">去导入照片</view>
      </view>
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
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import TabBar from '@/components/tab-bar.vue'
import PrImage from '@/components/pr-image.vue'
import PrViewer from '@/components/pr-viewer.vue'
import PrFilterSheet from '@/components/pr-filter-sheet.vue'
import PrError from '@/components/pr-error.vue'
import { api, thumbUrl, ensureDevice, confirmDeletePhoto } from '@/api'
import { rectOf } from '@/utils/flip'
import { filterCss, normalizeStrength } from '@/utils/filters'
import { usePhotoFilterSheet } from '@/utils/photoFilter'

/**
 * P1 那年今日：3 秒内给出一张用户自己都忘了的照片。
 * 空态不弹窗：服务端会把"最近有照片的一天"整批给回来，前端只负责换个文案。
 *
 * r2：这一页是"灯箱" —— 背景压到 Z0，标题收成两行，横滑的印样卡接近整屏，
 * 指示点做成一排带帧号的底片框，底部只留一句话。和首页的首屏构图完全不同。
 */
const loading = ref(true)
const errorMsg = ref('')
const empty = ref(false)
const fallbackDay = ref('')
const yearsAgo = ref(0)
const cards = ref([])
const activeIdx = ref(0)

const today = new Date()
const todayLabel = `${today.getMonth() + 1}月${today.getDate()}日`

const heroText = computed(() => {
  if (loading.value) return '正在翻…'
  if (empty.value) return '今天没拍'
  return yearsAgo.value > 0 ? `${yearsAgo.value} 年前的今天` : '今天'
})

function yearOf(day) {
  return day ? day.slice(0, 4) : ''
}

function humanDay(day) {
  if (!day) return ''
  const [, m, d] = day.split('-')
  return `${Number(m)}月${Number(d)}日`
}

const sayLine = computed(() => {
  if (!cards.value.length) return ''
  const first = cards.value[0]
  const sameDay = cards.value.every((c) => c.day === first.day)
  if (sameDay) {
    return `${humanDay(first.day)} 这一天，一共 ${cards.value.length} 张。`
  }
  // 往年同月同日可能跨多年：说明是「从最近那年往回翻」
  return `从 ${humanDay(first.day)} 开始往回翻，一共 ${cards.value.length} 张。`
})

async function load() {
  loading.value = true
  errorMsg.value = ''
  try {
    await ensureDevice()
    const data = await api.memoryToday()
    empty.value = !!data.empty
    fallbackDay.value = data.fallbackDay || ''
    yearsAgo.value = data.yearsAgo || 0
    cards.value = (data.items || []).map((it) => ({
      id: it.id,
      day: it.day,
      city: it.city,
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

onShow(load)

/* ---- 横滑：吸附由 CSS scroll-snap 负责；这里只算视差 / 压暗 / 指示点 ---- */
const sysInfo = uni.getSystemInfoSync()
const CARD_GAP = 12
const cardW = sysInfo.windowWidth * 0.88 + CARD_GAP   // 卡片宽 + gap，与 CSS 保持一致
const scrollLeft = ref(0)

function onRailScroll(e) {
  scrollLeft.value = e.detail.scrollLeft || 0
  activeIdx.value = Math.max(
    0,
    Math.min(cards.value.length - 1, Math.round(scrollLeft.value / cardW))
  )
}

/** 当前滑到第几张（可以是小数）：用于视差与压暗的连续计算 */
function railProgress() {
  return scrollLeft.value / cardW
}

/** 3% 视差：偏离中心的卡片把照片往反方向挪一点，最多 3% 卡宽（照片放大 6% 兜边） */
function parallaxX(i) {
  const max = cardW * 0.03
  const off = i - railProgress()
  return Math.max(-max, Math.min(max, -off * max))
}

/** 卡边压暗：越靠边越暗，中心卡保持原亮度 */
function dimOf(i) {
  const off = Math.abs(i - railProgress())
  return Math.min(0.55, off * 0.55)
}

/* ---------------- 大图 ---------------- */
const viewerOn = ref(false)
const viewerUrl = ref('')
const viewerCss = ref('')
const viewerYear = ref('')
const viewerMeta = ref('')
const viewerIdx = ref(-1)
const viewerFrom = ref(null)

async function openViewer(i) {
  viewerIdx.value = i
  const c = cards.value[i]
  viewerUrl.value = c.url
  viewerCss.value = c.filterCss || ''
  viewerYear.value = `${yearOf(c.day)}年${humanDay(c.day)}`
  viewerMeta.value = c.city || '未知地点'
  viewerFrom.value = await rectOf('#pv-c' + i)
  viewerOn.value = true
}

function closeViewer() {
  viewerOn.value = false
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
  openFilterSheet(cards.value[viewerIdx.value])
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
  const cur = cards.value[viewerIdx.value]
  if (cur && cur.id === id) viewerCss.value = css
}

async function deleteCurrent() {
  const item = cards.value[viewerIdx.value]
  if (!item) return
  const ok = await confirmDeletePhoto(item.id)
  if (!ok) return
  viewerOn.value = false
  cards.value.splice(viewerIdx.value, 1)
  viewerIdx.value = -1
  if (!cards.value.length) load()   // 删光了重新拉（会走空态/兜底）
}

function goHome() {
  uni.redirectTo({ url: '/pages/home/index' })
}
function goImport() {
  uni.navigateTo({ url: '/pages/import/index' })
}
</script>

<style scoped lang="scss">
/* 灯箱：比首页更黑一档（Z0），照片是最亮的东西 */
.page {
  min-height: 100vh;
  background-color: $z0;
  @include safelight(50%, 26%, 62%);
  background-size: 100% 560px;
  background-repeat: no-repeat;
  padding-bottom: 96px;
  box-sizing: border-box;
}

/* ---------------- 抬头（收成两行） ---------------- */
.head {
  padding: 30px $gutter 0;
}
.head-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.legend {
  @include legend;
  color: $z7;
}
.back {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 32px;
  padding: 0 10px 0 8px;
  box-shadow: inset 0 0 0 1px $z5;
  @include press(0.95);
}
.chev {
  width: 7px;
  height: 7px;
  border-left: 1.2px solid $z9;
  border-bottom: 1.2px solid $z9;
  transform: rotate(45deg);
}
.back-t {
  font-size: 12px;
  letter-spacing: 0.06em;
  color: $z9;
}
.hero {
  display: block;
  margin-top: 18px;
  font-size: 26px;
  line-height: 1.15;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: $z10;
}
.sub {
  display: block;
  margin-top: 6px;
  font-size: 13px;
  line-height: 1.5;
  color: $text-mid;
}

/* ---------------- 加载：一张还没显影的印样 ---------------- */
.sk-wrap {
  padding: 18px $gutter 0;
}
.sk {
  @include hatch-skeleton;
}
.sk-card {
  height: 56vh;
  min-height: 300px;
}
.sk-t {
  display: block;
  margin-top: 14px;
  font-size: 12.5px;
  color: $text-mid;
}
.err-wrap {
  padding: 0 $gutter;
}

/* ---------------- 横滑印样（灯箱） ---------------- */
.rail {
  white-space: nowrap;
  margin-top: 16px;
  -webkit-overflow-scrolling: touch;
}
/* E2 吸附：真正滚动的是 uni-scroll-view 内部那层（overflow-x:auto），
   scroll-snap-type 必须挂到它身上，挂在 .rail（外层，overflow:visible）不生效（实测过）。
   r2：缩进放到 .rail-inner，吸附位置靠 scroll-padding-left 对齐，卡片永远离屏幕边 16px */
.rail :deep(.uni-scroll-view) {
  scroll-snap-type: x mandatory;
  scroll-padding-left: 16px;
}
.rail-inner {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 0 16px;
}
.card {
  width: 88vw;
  flex: 0 0 88vw;
  scroll-snap-align: start;
  scroll-snap-stop: always;
  background-color: $paper;
  padding: 4px 4px 0;
  @include paper-fiber;
  @include settle(0);
  @include press(0.995);
}
.card-win {
  position: relative;
  width: 100%;
  height: 56vh;
  min-height: 300px;
  overflow: hidden;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $rule-paper;
}
/* 比卡宽 6%（左右各 3%）：视差平移时不会露出黑边 */
.card-photo-wrap {
  position: absolute;
  left: -3%;
  top: 0;
  width: 106%;
  height: 100%;
  will-change: transform;
}
.card-photo {
  width: 100%;
  height: 100%;
}
/* 卡边压暗：非当前卡压一层最深 zone，眼睛自然落在中间那张 */
.card-dim {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  background-color: $z0;
  pointer-events: none;
  transition: opacity 120ms linear;
}

/* 记录条：只留年份 + 日期·地点（页码交给下面的底片框） */
.card-rec {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 10px 6px 11px;
}
.rec-year {
  @include quantity;
  font-size: 17px;
  line-height: 1;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: $ink;
}
.rec-where {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  line-height: 1.3;
  color: $ink-dim;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 指示点 = 底片框（框里是帧号） */
.dots {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
  padding: 14px 24px 0;
}
.fdot {
  min-width: 18px;
  height: 21px;
  padding: 0 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: inset 0 0 0 1px $z4;
  background-color: rgba(7, 8, 10, 0.6);
  transition: background-color 180ms $ease-out, box-shadow 180ms $ease-out;

  &.on {
    background-color: $mag;
    box-shadow: inset 0 0 0 1px $mag-hi;
  }
}
.fdot-n {
  @include quantity;
  font-size: 11px;
  line-height: 1;
  color: $z7;
  transition: color 180ms $ease-out;

  .fdot.on & {
    color: $z10;
  }
}

/* 底部一句话 */
.foot {
  padding: 18px $gutter 0;
}
.say {
  display: block;
  font-size: 15px;
  line-height: 1.5;
  font-weight: 500;
  color: $z9;
}
.hint {
  display: block;
  margin-top: 4px;
  font-size: 11.5px;
  letter-spacing: 0.08em;
  color: $z7;
}

/* ---------------- 空态 ---------------- */
.empty {
  padding: 26px $gutter 0;
}
.blank-print {
  position: relative;
  height: 200px;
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
.empty-t {
  display: block;
  margin-top: 16px;
  font-size: 15px;
  line-height: 1.5;
  color: $z9;
}
.empty-btn {
  display: inline-block;
  margin-top: 14px;
  padding: 12px 28px;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z10;
  background-color: $mag;
  @include press(0.97);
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
  .card {
    animation: none;
  }
  .card-dim,
  .card-photo-wrap {
    transition: none;
  }
}
</style>
