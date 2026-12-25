<template>
  <view class="page">
    <view class="head">
      <view class="head-main">
        <view class="head-rule"></view>
        <view class="head-top">
          <text class="legend">年度印样 · ANNUAL CONTACT SHEET</text>
          <text class="legend">{{ spanText }}</text>
        </view>
        <text class="title year">{{ displayYear }}</text>
        <text class="sub" v-if="data">这一年，你留下了 {{ data.photoCount }} 张</text>
        <text class="sub" v-else-if="!loading && !errorMsg && !years.length">还没有可印的年份</text>
      </view>
      <view class="close" @tap="back">
        <view class="x x-a"></view>
        <view class="x x-b"></view>
      </view>
    </view>

    <!-- 年份 chips：只列有照片的年份（倒序），默认落最近有数据的一年 -->
    <scroll-view v-if="years.length" class="chips" scroll-x :show-scrollbar="false">
      <view class="chips-row">
        <view
          class="chip"
          :class="{ on: y.year === currentYear }"
          v-for="y in years"
          :key="y.year"
          @tap="selectYear(y.year)"
        >
          <text class="chip-y">{{ y.year }}</text>
          <text class="chip-n">{{ y.count }}</text>
        </view>
      </view>
    </scroll-view>

    <!-- 加载：排线占位（不是灰块，也不出「正在加载」文字） -->
    <view v-if="loading && !data && !errorMsg" class="sk-wrap">
      <view class="sk sk-kpi"></view>
      <view class="sk-grid">
        <view class="sk sk-cell" v-for="n in 12" :key="'sk' + n"></view>
      </view>
    </view>

    <view v-else-if="errorMsg" class="err-wrap">
      <pr-error :msg="errorMsg" @retry="retry" />
    </view>

    <!-- 空态：一个年份都没有（零照片用户）—— 不调 /api/yearbook，直接给唯一动作 -->
    <view v-else-if="!years.length" class="empty">
      <view class="blank-print">
        <view class="plus plus-h"></view>
        <view class="plus plus-v"></view>
      </view>
      <view class="empty-body">
        <text class="empty-title">还没有印样</text>
        <text class="empty-sub">先导入一组照片</text>
        <view class="empty-btn" @tap="goImport">去导入</view>
      </view>
    </view>

    <view v-else-if="data" class="body settle-anim">
      <!-- KPI 三格 -->
      <view class="kpi">
        <view class="kpi-cell">
          <text class="kpi-v">{{ data.photoCount }}</text>
          <text class="kpi-k">张照片</text>
        </view>
        <view class="kpi-cell">
          <text class="kpi-v">{{ data.dayCount }}</text>
          <text class="kpi-k">天</text>
        </view>
        <view class="kpi-cell">
          <text class="kpi-v">{{ data.cityCount }}</text>
          <text class="kpi-k">个地方</text>
        </view>
      </view>

      <!-- 12 个月印样格：3 列 × 4 行，恒 12 格（01–12 都在；空月不隐藏） -->
      <view class="sec-head">
        <text class="sec-t">12 个月印样</text>
        <text class="sec-lead">每月最新的一张</text>
      </view>
      <view class="grid">
        <view class="cell" :class="{ empty: !m.hasCover }" v-for="m in data.months" :key="m.month">
          <view class="cell-win">
            <pr-image
              v-if="m.hasCover"
              class="cell-img"
              :src="m.url"
              :filter="m.filterCss"
              mode="aspectFill"
              :lazy="false"
            />
            <view v-else class="cell-blank"></view>
          </view>
          <view class="cell-cap">
            <text class="cell-m">{{ m.monthLabel }}</text>
            <text class="cell-n">{{ m.count > 0 ? m.count + ' 张' : '—' }}</text>
          </view>
        </view>
      </view>

      <!-- 城市 Top3：没有城市数据时整块不显示（不写「未知地点」） -->
      <view class="block" v-if="data.cities.length">
        <view class="block-head">
          <text class="block-t">这一年去过的地方</text>
          <text class="block-lead">按张数前三</text>
        </view>
        <view class="city-row" v-for="(c, i) in data.cities" :key="c.label">
          <text class="city-i">{{ orderLabel(i) }}</text>
          <text class="city-l">{{ c.label }}</text>
          <text class="city-n">{{ c.count }} 张</text>
        </view>
      </view>

      <!-- 最常用的风格（名字只来自 utils/filters.js 的 filterName） -->
      <view class="block">
        <view class="block-head">
          <text class="block-t">最常用的风格</text>
        </view>
        <text class="style-v" v-if="data.topFilter">{{ topFilterText }}</text>
        <text class="style-v dim" v-else>整年都是原片</text>
      </view>

      <!-- 保存印样：本页唯一的洋红动作 -->
      <view class="foot">
        <view class="foot-rule"></view>
        <view class="save-btn" @tap="openSheet">
          <text class="save-t">保存印样</text>
        </view>
        <text class="foot-note">只导出 {{ displayYear }} 这一年的一张长图；不含公开链接</text>
      </view>
    </view>

    <!-- 保存印样：1080×1920 长图 + 预览浮层（与分享浮层同一套取图/烘焙/兜底） -->
    <pr-yearbook-sheet
      :show="sheetShow"
      :year="displayYear"
      :payload="sheetPayload"
      @close="sheetShow = false"
    />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import PrImage from '@/components/pr-image.vue'
import PrError from '@/components/pr-error.vue'
import PrYearbookSheet from '@/components/pr-yearbook-sheet.vue'
import { api, thumbUrl, ensureDevice } from '@/api'
import { filterCss, filterName } from '@/utils/filters'

/**
 * 年度印样（年度回顾 / Annual Contact Sheet）。
 *
 * <p>口径（SPEC §0.1）：只算当前用户自己的照片（后端主集合已定）；年份 = shot_day 的年份；
 * 12 格恒 12 格（空月占位不隐藏）；页面文案一律「留下 / 存进」，不写「拍摄了 N 张」。</p>
 *
 * <p>年份加载：onLoad → /api/yearbook/years（只列有照片的年份、倒序）→ 空 → 空态（不调
 * /api/yearbook）；否则默认落第一个 → /api/yearbook?year=。页面内按年缓存，切回已看过的年份不重发请求。</p>
 *
 * <p>二级页：没有底部 tab-bar，抬头右侧是返回（照 place / import 页的返回做法）。</p>
 */
const loading = ref(true)
const errorMsg = ref('')
/** [{ year, count }]，后端已倒序；空数组 = 零照片用户（空态） */
const years = ref([])
/** 当前选中的年份（点 chips 即变，重试时照样按它重取） */
const currentYear = ref('')
/** 当前年份的印样数据（mapResp 映射后的形状）；null = 还没有 */
const data = ref(null)
const sheetShow = ref(false)

/** 按年缓存：切回已看过的年份不重新请求（页面自己的缓存，不进响应式） */
const cache = {}

let reqSeq = 0
let inited = false
/** boot() 是否已走完一轮（成功 / 空态 / 失败都算）—— onShow 回灌只认它，避免加载中重复 boot */
let booted = false

const yearNow = new Date().getFullYear()

/** 抬头右侧：有数据的年份区间（`2018–2026`）；只有一个年份就写那年 */
const spanText = computed(() => {
  const list = years.value
  if (!list.length) return String(yearNow)
  const hi = list[0].year
  const lo = list[list.length - 1].year
  return hi === lo ? String(hi) : `${lo}–${hi}`
})

const displayYear = computed(() => {
  if (data.value && data.value.year) return String(data.value.year)
  if (currentYear.value) return String(currentYear.value)
  return '—'
})

/** 最常用的风格：`旧相纸·暖棕 · 24 张`（名字只来自 filterName） */
const topFilterText = computed(() => {
  const tf = data.value && data.value.topFilter
  if (!tf) return ''
  return `${filterName(tf.filterId)} · ${tf.count} 张`
})

/** 传给保存印样组件的 payload（covers 恒 12 项，空月 url/filterCss 为空） */
const sheetPayload = computed(() => {
  const d = data.value
  if (!d) return null
  return {
    year: d.year,
    photoCount: d.photoCount,
    dayCount: d.dayCount,
    cityCount: d.cityCount,
    cities: d.cities.map((c) => ({ label: c.label, count: c.count })),
    covers: d.months.map((m) => ({
      month: m.month,
      count: m.count,
      url: m.url,
      filterCss: m.filterCss
    }))
  }
})

/** 城市前三的名次：01 / 02 / 03（等宽读数） */
function orderLabel(i) {
  return i + 1 < 10 ? '0' + (i + 1) : String(i + 1)
}

/**
 * 说明：`months` 恒 12 项由后端保证；这里再兜一层（缺的月份补 count=0），
 * `cities` / `topFilter` 缺失一律按「没有」处理（SPEC §0.2 non_null 省略语义）。
 */
function mapResp(resp, fallbackYear) {
  const r = resp || {}
  const rawMonths = Array.isArray(r.months) ? r.months : []
  const months = []
  for (let m = 1; m <= 12; m++) {
    const hit = rawMonths.find((x) => x && Number(x.month) === m) || null
    const count = hit ? Number(hit.count) || 0 : 0
    const cover = hit && hit.cover ? hit.cover : null
    const photoId = cover && cover.photoId ? Number(cover.photoId) : 0
    months.push({
      month: m,
      monthLabel: m < 10 ? '0' + m : String(m),
      count,
      hasCover: !!photoId,
      photoId,
      url: photoId ? thumbUrl(photoId) : '',
      // 封面滤镜 css 在映射处预算好（照 place / timeline 的写法），模板里只取字段
      filterCss: photoId ? filterCss(cover.filterId, cover.filterVersion, cover.filterStrength) : ''
    })
  }
  const cities = (Array.isArray(r.cities) ? r.cities : [])
    .map((c) => ({ label: (c && c.label) || '', count: (c && Number(c.count)) || 0 }))
    .filter((c) => c.label)
  const tf = r.topFilter && r.topFilter.filterId
    ? { filterId: r.topFilter.filterId, filterVersion: r.topFilter.filterVersion, count: Number(r.topFilter.count) || 0 }
    : null

  return {
    year: Number(r.year) || Number(fallbackYear) || 0,
    photoCount: Number(r.photoCount) || 0,
    dayCount: Number(r.dayCount) || 0,
    cityCount: Number(r.cityCount) || 0,
    firstDay: r.firstDay || '',
    lastDay: r.lastDay || '',
    months,
    cities,
    topFilter: tf
  }
}

/** 取某一年的印样：命中缓存就不发请求 */
async function loadYear(y) {
  // 先取序号：命中缓存也要作废在途请求 —— 否则「点 2026（在途）→ 立刻点已缓存的 2025」时
  // 2026 的响应回来 seq === reqSeq 仍成立，会把正文覆盖成 2026，而 chips 高亮的是 2025
  const seq = ++reqSeq
  const key = String(y)
  // chips 高亮（currentYear）先落定，再换正文，两者不会出现「新年份高亮 + 旧年份正文」
  currentYear.value = Number(y)
  const hit = cache[key]
  if (hit) {
    data.value = hit
    errorMsg.value = ''
    loading.value = false
    return
  }
  // 没命中缓存：清掉旧年份正文，排线骨架（loading && !data）随之出现（切年有反馈）
  data.value = null
  loading.value = true
  errorMsg.value = ''
  try {
    const resp = await api.yearbook(key)
    const mapped = mapResp(resp, key)
    cache[key] = mapped
    if (seq === reqSeq) data.value = mapped
  } catch (e) {
    if (seq === reqSeq) {
      data.value = null
      errorMsg.value = (e && e.message) || '加载失败'
    }
  } finally {
    if (seq === reqSeq) loading.value = false
  }
}

/** 全程重走：年份列表 → 最近有数据的那一年 */
async function boot() {
  const seq = ++reqSeq
  booted = false
  loading.value = true
  errorMsg.value = ''
  data.value = null
  try {
    await ensureDevice()
    const resp = await api.yearbookYears()
    const list = ((resp && resp.years) || [])
      .map((it) => ({ year: Number(it && it.year) || 0, count: Number(it && it.count) || 0 }))
      .filter((it) => it.year > 0)
    if (seq !== reqSeq) return
    years.value = list
    if (!list.length) {
      // 零照片用户：直接空态，不调 /api/yearbook
      currentYear.value = ''
      data.value = null
      loading.value = false
      booted = true
      return
    }
    await loadYear(list[0].year)
    booted = true
  } catch (e) {
    if (seq !== reqSeq) return
    years.value = []
    data.value = null
    errorMsg.value = (e && e.message) || '加载失败'
    loading.value = false
    booted = true
  }
}

onLoad(() => {
  inited = true
  boot()
})

/**
 * 首帧的 onShow 紧跟 onLoad（此刻 boot 还没走完，booted 仍是 false，直接跳过）。
 * 只有「已经走完一轮 boot、且确实是空态」的页面从导入页回来时重走一遍 ——
 * 否则用户导完照片回来还是空态。用 booted 而不是 loading 判断，避免首帧空返回的窄窗口重复请求。
 */
onShow(() => {
  if (inited && booted && !years.value.length) boot()
})

function selectYear(y) {
  if (String(y) === String(currentYear.value) && data.value && !errorMsg.value) return
  if (loading.value && String(y) === String(currentYear.value)) return
  loadYear(y)
}

function retry() {
  if (!years.value.length) boot()
  else loadYear(currentYear.value || years.value[0].year)
}

function openSheet() {
  if (!data.value) return
  sheetShow.value = true
}

function goImport() {
  uni.navigateTo({ url: '/pages/import/index' })
}

function back() {
  // 优先原路返回（从「我的」进来的就回我的）；直接打开/刷新时页面栈只有 1 层，
  // H5 上 navigateBack 会静默无效（连 fail 都不触发）→ 显式 redirectTo 兜底到「我的」
  let stackLen = 0
  try {
    stackLen = (typeof getCurrentPages === 'function' && getCurrentPages() && getCurrentPages().length) || 0
  } catch (e) {
    stackLen = 0
  }
  if (stackLen > 1) {
    uni.navigateBack({ fail: () => uni.redirectTo({ url: '/pages/mine/index' }) })
  } else {
    uni.redirectTo({ url: '/pages/mine/index' })
  }
}
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background-color: $field;
  @include safelight(80%, 0%, 52%);
  background-size: 100% 320px;
  background-repeat: no-repeat;
  padding: 30px $gutter 40px;
  box-sizing: border-box;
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
  gap: 10px;
  padding-top: 8px;
}
.legend {
  @include legend;
  color: $z7;
}
/* 大年份：整页的读数，等宽数字 */
.title.year {
  display: block;
  margin-top: 14px;
  @include quantity;
  font-size: 62px;
  line-height: 0.9;
  font-weight: 600;
  letter-spacing: -0.04em;
  color: $z10;
}
.sub {
  display: block;
  margin-top: 10px;
  font-size: 13px;
  line-height: 1.6;
  color: $text-mid;
}
/* 返回：方纸片 + 两笔画的 ×（与导入 / 地点页同一个做法；44px 保证点按区） */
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

/* ---------------- 年份 chips ---------------- */
.chips {
  margin-top: 16px;
  width: 100%;
  white-space: nowrap;
}
.chips-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 2px;
}
/* 未选中的年份：暗面上一张纸片 */
.chip {
  flex: 0 0 auto;
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-height: 38px;
  padding: 9px 13px;
  box-sizing: border-box;
  background-color: $z2;
  box-shadow: inset 0 0 0 1px $z4;
  @include press(0.97);
}
/* 选中的年份：反白（洋红留给「保存印样」那一个动作） */
.chip.on {
  background-color: $z9;
  box-shadow: inset 0 0 0 1px $z9;
}
.chip-y {
  @include quantity;
  font-size: 13px;
  line-height: 1;
  font-weight: 600;
  color: $z9;
}
.chip-n {
  @include quantity;
  font-size: 11px;
  line-height: 1;
  color: $z7;
}
.chip.on .chip-y {
  color: $ink;
}
.chip.on .chip-n {
  color: $ink-dim;
}

/* ---------------- 骨架：排线 ---------------- */
.sk-wrap {
  margin-top: 20px;
}
.sk {
  @include hatch-skeleton;
}
.sk-kpi {
  height: 58px;
}
.sk-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin-top: 16px;
}
.sk-cell {
  aspect-ratio: 1 / 1;
}

.err-wrap {
  padding: 0;
}

/* ---------------- 空态：空白印相 ---------------- */
.empty {
  padding: 34px 0 0;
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
  padding: 13px 28px;
  line-height: 1.3;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z10;
  background-color: $mag;
  @include press(0.97);
}

/* ---------------- 正文 ---------------- */
.settle-anim {
  animation: pr-settle 320ms $ease-settle both;
}

/* KPI 三格 */
.kpi {
  display: flex;
  margin-top: 20px;
  border-top: 1px solid $z4;
}
.kpi-cell {
  flex: 1 1 0;
  min-width: 0;
  padding: 13px 0 0;
}
.kpi-cell + .kpi-cell {
  border-left: 1px solid $z4;
  padding-left: 12px;
}
.kpi-v {
  display: block;
  @include quantity;
  font-size: 30px;
  line-height: 1;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: $z9;
}
.kpi-k {
  display: block;
  margin-top: 8px;
  font-size: 11px;
  letter-spacing: 0.1em;
  color: $z7;
}

/* 小节头 */
.sec-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-top: 26px;
  padding-bottom: 8px;
  border-bottom: 1px solid $z4;
}
.sec-t {
  display: block;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: $z9;
}
.sec-lead {
  font-size: 12px;
  color: $z7;
}

/* ---------------- 12 格印样（3 列 × 4 行，恒 12 格） ---------------- */
.grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  margin-top: 10px;
}
.cell {
  @include film-cell;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.cell-win {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  background-color: $z3;
}
.cell.empty .cell-win {
  background-color: transparent;
}
/* 空月：虚线空占位（不隐藏这一格） */
.cell-blank {
  position: absolute;
  left: 5px;
  top: 5px;
  right: 5px;
  bottom: 5px;
  border: 1px dashed $z5;
}
.cell-img {
  width: 100%;
  height: 100%;
}
.cell-cap {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 6px 7px;
}
.cell-m {
  @include quantity;
  font-size: 12px;
  line-height: 1;
  font-weight: 600;
  color: $z9;
}
.cell-n {
  @include quantity;
  font-size: 11px;
  line-height: 1;
  color: $z7;
}
.cell.empty .cell-m {
  color: $z7;
}

/* ---------------- 说明块（城市 Top3 / 最常用风格） ---------------- */
.block {
  padding-top: 22px;
}
.block-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.block-t {
  display: block;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: $z9;
}
.block-lead {
  font-size: 12px;
  color: $z7;
}
.city-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid $z4;
}
.city-i {
  flex: 0 0 auto;
  @include quantity;
  font-size: 11px;
  color: $z6;
}
.city-l {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 14px;
  color: $z9;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.city-n {
  flex: 0 0 auto;
  @include quantity;
  font-size: 12px;
  color: $z7;
}
.style-v {
  display: block;
  margin-top: 10px;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: $z9;

  &.dim {
    font-weight: 400;
    color: $z7;
  }
}

/* ---------------- 保存印样（本页唯一的洋红动作） ---------------- */
.foot {
  margin-top: 28px;
}
.foot-rule {
  height: 1px;
  background-color: $z4;
}
.save-btn {
  margin-top: 18px;
  min-height: 50px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: $mag;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);
  @include press(0.97);
}
.save-t {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: $z10;
}
.foot-note {
  display: block;
  margin-top: 10px;
  font-size: 11.5px;
  line-height: 1.6;
  color: $z7;
}

@include reduce-motion {
  .settle-anim {
    animation: none;
  }
}
</style>
