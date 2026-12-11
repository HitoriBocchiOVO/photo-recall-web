<template>
  <view class="page">
    <view class="head">
      <view class="head-row">
        <view>
          <text class="title">你的过去</text>
          <text class="sub">{{ total }} 张{{ years.length ? ' · ' + oldestYear + ' 至今' : '' }}</text>
        </view>
        <view class="mini-btn" @tap="goImport">导入照片</view>
      </view>
    </view>

    <view v-if="loading" class="sk-grid">
      <view class="sk sk-cell" v-for="n in 9" :key="'sk' + n"></view>
    </view>
    <view v-else-if="errorMsg" class="hint-row">
      {{ errorMsg }} <text class="retry" @tap="reload">重试</text>
    </view>
    <view v-else-if="!groups.length" class="empty">
      <view class="film">
        <view class="film-hole"></view>
        <view class="film-hole"></view>
        <view class="film-window"><text class="film-x">＋</text></view>
      </view>
      <text class="empty-title">这里会是你的过去</text>
      <text class="empty-sub">导入之后，按年往下翻</text>
      <view class="empty-btn" @tap="goImport">选照片</view>
    </view>

    <scroll-view
      v-else
      class="tl"
      scroll-y
      :show-scrollbar="false"
      @scrolltolower="loadMore"
    >
      <view v-for="(g, gi) in groups" :key="g.year" class="group fade-anim" :style="{ animationDelay: gi * 80 + 'ms' }">
        <text class="year">{{ g.year }}</text>
        <view class="grid">
          <view class="cell" :class="cellSpan(g.items.length, i)" v-for="(item, i) in g.items" :key="item.id">
            <pr-image class="cell-img" :src="item.url" mode="aspectFill" @tap="open(item)" />
          </view>
        </view>
      </view>
      <text class="end">{{ hasMore ? '上滑加载更多' : '再往前就没有了' }}</text>
    </scroll-view>

    <tab-bar current="timeline" />

    <view class="viewer" v-if="viewerOn" @tap="viewerOn = false">
      <image class="viewer-img" :src="viewerUrl" mode="aspectFit" />
      <view class="viewer-del" @tap.stop="deleteCurrent">删除这张</view>
      <view class="viewer-close" @tap.stop="viewerOn = false">×</view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import TabBar from '@/components/tab-bar.vue'
import PrImage from '@/components/pr-image.vue'
import { api, thumbUrl, ensureDevice, confirmDeletePhoto } from '@/api'

/**
 * P2 时间线：按年翻自己的过去，游标分页（不是 offset）。
 * 真实数据来自 /api/timeline，按 shotDay 在客户端分组到年份。
 */
const loading = ref(true)
const errorMsg = ref('')
const items = ref([])
const years = ref([])
const total = ref(0)
const cursor = ref('')
const hasMore = ref(false)

const oldestYear = computed(() => (years.value.length ? years.value[years.value.length - 1].year : ''))

const groups = computed(() => {
  const map = new Map()
  for (const it of items.value) {
    const y = it.day ? it.day.slice(0, 4) : '未知'
    if (!map.has(y)) map.set(y, [])
    map.get(y).push(it)
  }
  return Array.from(map.entries()).map(([year, list]) => ({ year, items: list }))
})

/** 网格错位：给瀑布感，规则固定（每 7 张一高一宽），避免随机导致重排抖动。 */
function cellSpan(len, i) {
  if (i === 0 && len >= 5) return 'tall'
  if (i === 3 && len >= 6) return 'wide'
  return ''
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
    items.value = items.value.concat(mapItems(page.items))
    cursor.value = page.nextCursor || ''
    hasMore.value = !!page.hasMore
  } catch (e) {
    errorMsg.value = e.message
  } finally {
    loading.value = false
  }
}

function mapItems(list) {
  return (list || []).map((it) => ({ id: it.id, day: it.day, city: it.city, url: thumbUrl(it.id) }))
}

onShow(reload)

/* ---------------- 大图 ---------------- */
const viewerOn = ref(false)
const viewerUrl = ref('')
const viewerId = ref(0)
function open(item) {
  viewerId.value = item.id
  viewerUrl.value = item.url
  viewerOn.value = true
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
  min-height: 100vh;
  background-color: $pr-bg;
  display: flex;
  flex-direction: column;
  padding-bottom: 72px;
  box-sizing: border-box;
}

.head {
  padding: 56px $pr-gap-page 8px;
}
.head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}
.title {
  display: block;
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.3px;
  color: $pr-text;
}
.sub {
  display: block;
  margin-top: 4px;
  font-size: 13px;
  color: $pr-text-dim;
}
.mini-btn {
  flex: 0 0 auto;
  margin-top: 4px;
  padding: 8px 14px;
  border: 1px solid #2a2b35;
  border-radius: 14px;
  font-size: 13px;
  color: $pr-text;
}

/* 骨架网格 */
.sk-grid {
  flex: 1;
  padding: 8px $pr-gap-page;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  align-content: start;
}
.sk { @include skeleton; border-radius: 12px; }
.sk-cell { aspect-ratio: 1 / 1; }

/* 分组入场（滚动到哪一组，哪一组淡入） */
.fade-anim { @include fade-up(0); }

.hint-row {
  padding: 30px $pr-gap-page;
  font-size: 14px;
  color: $pr-text-dim;
}
.retry {
  margin-left: 8px;
  color: $pr-film;
}

.empty {
  padding: 52px $pr-gap-page;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.empty-title {
  margin-top: 24px;
  font-size: 20px;
  font-weight: 600;
  color: $pr-text;
}
.empty-sub {
  margin-top: 8px;
  font-size: 13px;
  color: $pr-text-dim;
}
.empty-btn {
  margin-top: 22px;
  padding: 11px 26px;
  font-size: 14px;
  font-weight: 600;
  color: #160a05;
  background-color: $pr-action;
  border-radius: 14px;
  @include press(0.97);
}

/* 胶片框（与首页同一套画法） */
.film {
  position: relative;
  width: 132px;
  height: 92px;
  border-radius: 10px;
  background: linear-gradient(160deg, #1c1d25, #121319);
  border: 1px solid #2a2b35;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 6px;
}
.film-hole {
  width: 6px;
  height: 9px;
  border-radius: 2px;
  background: #0b0b0f;
  box-shadow: 0 -30px 0 #0b0b0f, 0 30px 0 #0b0b0f;
}
.film-window {
  position: absolute;
  left: 26px;
  right: 26px;
  top: 18px;
  bottom: 18px;
  border-radius: 4px;
  background: #0b0b0f;
  border: 1px dashed #33353f;
  display: flex;
  align-items: center;
  justify-content: center;
}
.film-x {
  font-size: 18px;
  color: #3d3f4a;
}

.tl {
  flex: 1;
  padding: 0 $pr-gap-page;
}
.year {
  display: block;
  padding: 20px 0 12px;
  font-size: 34px;
  font-weight: 700;
  letter-spacing: -1px;
  color: $pr-film;
}
.grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-auto-flow: dense;
  gap: 8px;
}
.cell {
  position: relative;
  aspect-ratio: 1 / 1;
  border-radius: 12px;
  overflow: hidden;
  background-color: #12131a;
  border: 1px solid $pr-line;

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
  display: block;
  padding: 26px 0 14px;
  text-align: center;
  font-size: 12px;
  color: #4a4a53;
}

.viewer {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 100;
  background-color: #000;
}
.viewer-img {
  width: 100%;
  height: 100%;
}
.viewer-del {
  position: absolute;
  left: 18px;
  bottom: 34px;
  z-index: 3;
  padding: 8px 16px;
  font-size: 13px;
  color: #ff8a65;
  background: rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 138, 101, 0.5);
  border-radius: 14px;
}
.viewer-close {
  position: absolute;
  top: 52px;
  right: 18px;
  width: 34px;
  height: 34px;
  line-height: 32px;
  text-align: center;
  border-radius: 50%;
  background-color: rgba(255, 255, 255, 0.1);
  color: #fff;
  font-size: 20px;
}
</style>
