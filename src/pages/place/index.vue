<template>
  <view class="page">
    <view class="head">
      <view class="head-main">
        <view class="head-rule"></view>
        <view class="head-top">
          <view class="legend-group">
            <text class="legend-num">{{ legendCount }}</text>
            <text class="legend">个地方</text>
          </view>
          <text class="legend">{{ yearNow }}</text>
        </view>
        <text class="title">去过的地方</text>
        <text class="sub">按导入照片时所在的省市归类，不是拍摄地</text>
      </view>
      <view class="close" @tap="back">
        <view class="x x-a"></view>
        <view class="x x-b"></view>
      </view>
    </view>

    <!-- 加载：排线占位（不是灰块，也不出「正在加载」文字） -->
    <view v-if="loading && !places.length" class="sk-list">
      <view class="sk-row" v-for="n in 6" :key="'sk' + n">
        <view class="sk sk-print"></view>
        <view class="sk-lines">
          <view class="sk sk-line"></view>
          <view class="sk sk-line sk-line-sub"></view>
        </view>
      </view>
    </view>

    <view v-else-if="errorMsg" class="err-wrap">
      <pr-error :msg="errorMsg" @retry="reload" />
    </view>

    <!-- 空态：一张空白印相 + 唯一的洋红动作 -->
    <view v-else-if="!places.length" class="empty">
      <view class="blank-print">
        <view class="plus plus-h"></view>
        <view class="plus plus-v"></view>
      </view>
      <view class="empty-body">
        <text class="empty-title">还没有去过的地方</text>
        <view class="empty-btn" @tap="goImport">选照片</view>
      </view>
    </view>

    <!-- 地点行：封面印样 + 地点名 + 「N 张 · 起止年份」 -->
    <view v-else class="rows">
      <view
        class="row settle-anim"
        :style="{ animationDelay: Math.min(i, 8) * 40 + 'ms' }"
        v-for="(p, i) in places"
        :key="p.key"
        @tap="open(p)"
      >
        <view class="row-print">
          <view class="row-win" :class="{ blank: !p.coverPhotoId }">
            <pr-image
              v-if="p.coverPhotoId"
              class="row-img"
              :src="thumbUrl(p.coverPhotoId)"
              :filter="p.coverFilterCss"
              mode="aspectFill"
            />
          </view>
        </view>
        <view class="row-main">
          <text class="row-t">{{ p.label }}</text>
          <text class="row-s">{{ metaOf(p) }}</text>
        </view>
        <view class="chev"></view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import PrImage from '@/components/pr-image.vue'
import PrError from '@/components/pr-error.vue'
import { api, thumbUrl, ensureDevice } from '@/api'
import { filterCss, normalizeStrength } from '@/utils/filters'

/**
 * 按地点回顾 · 地点列表（「去过的地方」）。
 *
 * <p>口径（见 SPEC §0）：地点 = 导入时定位到的省市（pr_photo.city），不是拍摄地；
 * 定位失败 / 旧照片归入「未知地点」桶（key = __unknown__）。
 * 排序、未知桶排最后、只算未删除的照片 —— 都由 /api/place/list 决定，前端只渲染。</p>
 *
 * <p>二级页：没有底部 tab-bar，抬头右侧是返回（照 import 页的返回做法）。</p>
 */
const loading = ref(true)
const loaded = ref(false)
const errorMsg = ref('')
const places = ref([])
const total = ref(0)

const yearNow = new Date().getFullYear()

/** 抬头左侧的读数：还没拿到数据时先给一条破折号，不写「正在加载…」 */
const legendCount = computed(() => (loaded.value && !errorMsg.value ? String(total.value) : '—'))

/** 年份段：同年只写一个年份（「3 张 · 2024」），跨年写「2019–2026」 */
function yearOf(day) {
  return day ? String(day).slice(0, 4) : ''
}

function metaOf(p) {
  const n = p.count || 0
  const a = yearOf(p.firstDay)
  const b = yearOf(p.lastDay)
  let span = ''
  if (a && b) span = a === b ? a : `${a}–${b}`
  else span = a || b
  return span ? `${n} 张 · ${span}` : `${n} 张`
}

function mapPlace(p) {
  const key = p.key || '__unknown__'
  const unknown = key === '__unknown__'
  return {
    key,
    label: p.label || (unknown ? '未知地点' : key),
    count: p.count || 0,
    firstDay: p.firstDay || '',
    lastDay: p.lastDay || '',
    coverPhotoId: p.coverPhotoId || 0,
    // 封面缩略图也要套滤镜：接口省略（原片）= '' / null
    coverFilterId: p.coverFilterId || '',
    coverFilterVersion: p.coverFilterVersion || null,
    // 强度 0..100：接口省略 / 空（存量行）= 100（SPEC §0.4）
    coverFilterStrength: normalizeStrength(p.coverFilterStrength),
    // css 在数据映射处预算好（照其余四页），模板里只取字段
    coverFilterCss: filterCss(p.coverFilterId, p.coverFilterVersion, p.coverFilterStrength)
  }
}

async function reload() {
  loading.value = true
  errorMsg.value = ''
  try {
    await ensureDevice()
    const resp = await api.placeList()
    const list = (resp && resp.places) || []
    places.value = list.map(mapPlace)
    // 后端给了 total（含未知桶）就用它；缺字段时退化成条数
    total.value = typeof resp?.total === 'number' ? resp.total : places.value.length
    loaded.value = true
  } catch (e) {
    errorMsg.value = e.message || '加载失败'
    places.value = []
    total.value = 0
    loaded.value = false
  } finally {
    loading.value = false
  }
}

// 从某个地点删完照片回来，张数会变 —— 每次回到本页都重拉一次
onShow(reload)

function open(p) {
  if (!p.key) return
  // count / from / to 带上这一行的真实口径（该地点总张数 + 首末日期）：
  // 详情页分页加载时抬头仍要显示「这个地点共 N 张」，不能拿已加载条数当总数
  uni.navigateTo({
    url:
      '/pages/place/detail?key=' +
      encodeURIComponent(p.key) +
      '&label=' +
      encodeURIComponent(p.label || p.key) +
      '&count=' +
      encodeURIComponent(String(p.count || 0)) +
      '&from=' +
      encodeURIComponent(p.firstDay || '') +
      '&to=' +
      encodeURIComponent(p.lastDay || '')
  })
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
  @include safelight(80%, 0%, 50%);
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
  padding-top: 8px;
}
.legend-group {
  display: flex;
  align-items: baseline;
  gap: 4px;
}
.legend {
  @include legend;
  color: $z7;
}
/* 读数走等宽（tabular），字号跟着 legend 走，不另开一档 */
.legend-num {
  @include quantity;
  font-size: 11px;
  line-height: 1.4;
  font-weight: 500;
  letter-spacing: 0.14em;
  color: $z7;
}
.title {
  display: block;
  margin-top: 14px;
  font-size: 26px;
  line-height: 1.15;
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
.sk-list {
  margin-top: 20px;
  border-top: 1px solid $z4;
}
.sk-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 76px;
  padding: 12px 2px;
  border-bottom: 1px solid $z4;
}
.sk {
  @include hatch-skeleton;
}
.sk-print {
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
}
.sk-lines {
  flex: 1 1 auto;
  min-width: 0;
}
.sk-line {
  height: 12px;
  width: 46%;
}
.sk-line-sub {
  margin-top: 8px;
  width: 30%;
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

/* ---------------- 地点行 ---------------- */
.rows {
  margin-top: 20px;
  border-top: 1px solid $z4;
}
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 76px;
  padding: 12px 2px;
  border-bottom: 1px solid $z4;
  @include press(0.995);
}
/* 封面 = 一张小印样：纸面 + 4px 纸边 + 照片窗口 */
.row-print {
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  padding: 4px;
  box-sizing: border-box;
  background-color: $paper;
  @include paper-fiber;
}
.row-win {
  width: 100%;
  height: 100%;
  overflow: hidden;
  box-sizing: border-box;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $rule-paper;

  &.blank {
    box-shadow: none;
    border: 1px dashed $z5;
  }
}
.row-img {
  width: 100%;
  height: 100%;
}
.row-main {
  flex: 1 1 auto;
  min-width: 0;
}
.row-t {
  display: block;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: $z9;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 张数 · 年份 = 读数，走等宽 */
.row-s {
  display: block;
  margin-top: 5px;
  @include quantity;
  font-size: 12px;
  line-height: 1.2;
  color: $z7;
}
.chev {
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  border-right: 1.2px solid $z7;
  border-top: 1.2px solid $z7;
  transform: rotate(45deg);
}

/* 落纸：逐行 40ms */
.settle-anim {
  animation: pr-settle 320ms $ease-settle both;
}

@include reduce-motion {
  .settle-anim {
    animation: none;
  }
}
</style>
