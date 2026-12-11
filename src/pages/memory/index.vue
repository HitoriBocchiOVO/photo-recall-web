<template>
  <view class="page">
    <view class="head">
      <view class="back" @tap="goHome">‹ 首页</view>
      <text class="head-date">{{ todayLabel }}</text>
      <text class="hero">{{ heroText }}</text>
      <text class="empty-sub" v-if="empty">{{ subText }}</text>
    </view>

    <view v-if="loading" class="loading">正在翻你的旧照片…</view>

    <view v-else-if="errorMsg" class="loading">
      {{ errorMsg }}
      <text class="retry" @tap="load">重试</text>
    </view>

    <template v-else>
      <scroll-view class="rail" scroll-x :show-scrollbar="false" @scroll="onRailScroll">
        <view class="rail-inner">
          <view class="card" v-for="(c, i) in cards" :key="c.id" @tap="openViewer(i)">
            <view class="card-img">
              <pr-image class="card-photo" :src="c.url" mode="aspectFill" />
              <text class="year-tag">{{ yearOf(c.day) }}</text>
            </view>
            <text class="card-meta">{{ humanDay(c.day) }}{{ c.city ? ' · ' + c.city : '' }}</text>
          </view>
        </view>
      </scroll-view>

      <view class="dots">
        <view class="dot" :class="{ on: activeIdx === i }" v-for="(c, i) in cards" :key="'d' + i" />
      </view>

      <view class="place" v-if="cards.length">
        {{ empty ? '最近有照片的一天是' : '那年今天' }} <text class="place-b">{{ humanDay(cards[0].day) }}</text>
      </view>
      <text class="hint">横滑翻相册 · 点开看大图</text>
    </template>

    <tab-bar current="home" />

    <view class="viewer" v-if="viewerOn" @tap="closeViewer">
      <pr-image class="viewer-img" :src="viewerUrl" mode="aspectFit" :lazy="false" />
      <view class="viewer-foot">
        <text class="viewer-year">{{ viewerYear }}</text>
        <text class="viewer-line">那天留下的照片</text>
        <view class="foot-row">
          <text class="viewer-meta">{{ viewerMeta }}</text>
          <text class="viewer-del" @tap.stop="deleteCurrent">删除</text>
        </view>
      </view>
      <view class="viewer-close" @tap.stop="closeViewer">×</view>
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
 * P1 那年今日：3 秒内给出一张用户自己都忘了的照片。
 * 空态不弹窗：服务端会把"最近有照片的一天"整批给回来，前端只负责换个文案。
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
  if (empty.value) return '这天没留下照片'
  return `${yearsAgo.value} 年前的今天`
})

const subText = computed(() =>
  empty.value && fallbackDay.value
    ? `把最近有照片的一天拿来了 · ${fallbackDay.value}`
    : ''
)

function yearOf(day) {
  return day ? day.slice(0, 4) : ''
}

function humanDay(day) {
  if (!day) return ''
  const [, m, d] = day.split('-')
  return `${Number(m)}月${Number(d)}日`
}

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
      url: thumbUrl(it.id)
    }))
  } catch (e) {
    errorMsg.value = e.message
  } finally {
    loading.value = false
  }
}

onShow(load)

function onRailScroll(e) {
  const info = uni.getSystemInfoSync()
  const cardW = info.windowWidth * 0.86 + 12
  activeIdx.value = Math.max(0, Math.min(cards.value.length - 1, Math.round(e.detail.scrollLeft / cardW)))
}

/* ---------------- 大图 ---------------- */
const viewerOn = ref(false)
const viewerUrl = ref('')
const viewerYear = ref('')
const viewerMeta = ref('')
const viewerIdx = ref(-1)

function openViewer(i) {
  viewerIdx.value = i
  const c = cards.value[i]
  viewerUrl.value = c.url
  viewerYear.value = `${yearOf(c.day)}年${humanDay(c.day)}`
  viewerMeta.value = `${c.city || '未知地点'} · ${i + 1}/${cards.value.length}`
  viewerOn.value = true
}

function closeViewer() {
  viewerOn.value = false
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
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background-color: $pr-bg;
  padding-bottom: 96px;
  box-sizing: border-box;
}

.head {
  padding: 56px $pr-gap-page 14px;
}
.back {
  display: inline-block;
  margin-bottom: 10px;
  padding: 5px 12px 5px 8px;
  font-size: 13px;
  color: #c9c7c1;
  border: 1px solid #2a2b35;
  border-radius: 12px;
}
.head-date {
  display: block;
  font-size: 13px;
  color: $pr-text-dim;
  letter-spacing: 0.5px;
}
.hero {
  display: block;
  margin-top: 6px;
  font-size: 34px;
  line-height: 1.15;
  font-weight: 600;
  letter-spacing: -0.5px;
  color: $pr-film;
}
.empty-sub {
  display: block;
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.6;
  color: $pr-text-dim;
}

.loading {
  padding: 40px $pr-gap-page;
  font-size: 14px;
  color: $pr-text-dim;
}
.retry {
  display: inline-block;
  margin-left: 10px;
  color: $pr-film;
}

.rail {
  white-space: nowrap;
  padding-left: $pr-gap-page;
}
.rail-inner {
  display: flex;
  gap: 12px;
  padding-right: $pr-gap-page;
}
.card {
  width: 86vw;
  flex: 0 0 86vw;
}
.card-img {
  position: relative;
  width: 100%;
  height: 62vh;
  border-radius: $pr-r-lg;
  overflow: hidden;
  background-color: #12131a;
  border: 1px solid $pr-line;
}
.card-photo {
  width: 100%;
  height: 100%;
}
.year-tag {
  position: absolute;
  left: 14px;
  top: 14px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 1px;
  color: #0b0b0f;
  background-color: $pr-film;
  padding: 3px 8px;
  border-radius: 8px;
}
.card-meta {
  display: block;
  margin-top: 10px;
  font-size: 13px;
  color: $pr-text-dim;
}

.dots {
  display: flex;
  gap: 6px;
  justify-content: center;
  padding: 14px 0 0;
}
.dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: #2e2f38;
  transition: all 0.2s ease;
  &.on {
    background-color: $pr-film;
    width: 16px;
    border-radius: 3px;
  }
}

.place {
  padding: 18px $pr-gap-page 0;
  font-size: 15px;
  color: #c9c7c1;
}
.place-b {
  color: $pr-text;
  font-weight: 600;
}
.hint {
  display: block;
  padding: 10px $pr-gap-page 0;
  font-size: 11px;
  color: #55555e;
}

.viewer {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 100;
  background-color: #000;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.viewer-img {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
}
.viewer-foot {
  position: relative;
  z-index: 2;
  padding: 90px 24px 40px;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.62) 42%, rgba(0, 0, 0, 0.94) 78%);
}
.viewer-year {
  display: block;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 1px;
  color: $pr-film;
}
.viewer-line {
  display: block;
  margin: 8px 0 10px;
  font-size: 20px;
  font-weight: 500;
  color: $pr-text;
}
.foot-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.viewer-meta {
  font-size: 12px;
  color: #bfbdb8;
}
.viewer-del {
  font-size: 13px;
  color: #ff8a65;
  padding: 6px 12px;
  border: 1px solid rgba(255, 138, 101, 0.45);
  border-radius: 12px;
}
.viewer-close {
  position: absolute;
  top: 52px;
  right: 18px;
  z-index: 3;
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
