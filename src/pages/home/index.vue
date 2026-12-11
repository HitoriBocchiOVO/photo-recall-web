<template>
  <view class="page">
    <!-- 问候 -->
    <view class="head">
      <text class="greet anim0">{{ greeting }}</text>
      <text class="date anim1">{{ todayLabel }} · {{ weekdayLabel }}</text>
      <text class="stat anim2" v-if="rollTotal > 0">你有 {{ rollTotal }} 张照片在这里，最长的一段从 {{ oldestYear }} 年开始</text>
      <text class="stat anim2" v-else-if="!loading">还没有照片，导入之后这里就会热闹起来</text>
    </view>

    <view v-if="loading" class="sk-wrap">
      <view class="sk sk-line w60"></view>
      <view class="sk-hero"></view>
      <view class="sk sk-line w30"></view>
      <view class="sk-row">
        <view class="sk sk-thumb"></view>
        <view class="sk sk-thumb"></view>
        <view class="sk sk-thumb"></view>
      </view>
    </view>
    <view v-else-if="errorMsg" class="hint">
      {{ errorMsg }} <text class="retry" @tap="load">重试</text>
    </view>

    <template v-else>
      <!-- 那年今日：和回忆页同一份数据，首页直接给，不用跳一次 -->
      <view class="mem-head anim3">
        <text class="mem-title">{{ empty ? '这天没留下照片' : yearsAgo + ' 年前的今天' }}</text>
        <text class="mem-more" v-if="cards.length" @tap="goMemory">全部 {{ cards.length }} 张 ›</text>
      </view>
      <text class="mem-sub" v-if="empty && fallbackDay">把最近有照片的一天拿来了 · {{ fallbackDay }}</text>

      <view class="hero-card anim4" v-if="cards.length" @tap="openViewer(0)">
        <pr-image class="hero-img" :src="cards[0].url" mode="aspectFill" />
        <view class="hero-tag">{{ yearOf(cards[0].day) }}</view>
        <view class="hero-foot">
          <text class="hero-day">{{ humanDay(cards[0].day) }}</text>
          <text class="hero-city">{{ cards[0].city || '未知地点' }}</text>
        </view>
      </view>
      <view class="hero-card empty-card anim4" v-else @tap="goImport">
        <!-- 胶片框：纯 CSS，没有图资源也能有质感 -->
        <view class="film">
          <view class="film-hole"></view>
          <view class="film-hole"></view>
          <view class="film-window"><text class="film-x">＋</text></view>
        </view>
        <text class="empty-title">你的第一张回忆，还差一次导入</text>
        <text class="empty-sub">只上传缩略图，不占你多少流量</text>
        <view class="empty-btn">选照片</view>
      </view>

      <!-- 很久没看了：往年的旧照横滑 -->
      <view class="row-head" v-if="oldOnes.length">
        <text class="row-title">很久没看了</text>
        <text class="row-more" @tap="goTimeline">时间线 ›</text>
      </view>
      <scroll-view v-if="oldOnes.length" class="strip" scroll-x :show-scrollbar="false">
        <view class="strip-inner">
          <view class="thumb" v-for="(p, i) in oldOnes" :key="p.id" @tap="openViewer(i + 1)">
            <pr-image class="thumb-img" :src="p.url" mode="aspectFill" />
            <text class="thumb-year">{{ yearOf(p.day) }}</text>
          </view>
        </view>
      </scroll-view>

      <!-- 今天的快入口 -->
      <view class="actions">
        <view class="action" @tap="goImport">
          <text class="a-title">导入照片</text>
          <text class="a-sub">只传缩略图，不占你多少流量</text>
        </view>
        <view class="action" @tap="goTimeline">
          <text class="a-title">全部时间线</text>
          <text class="a-sub">按年翻你所有的过去</text>
        </view>
      </view>
    </template>

    <tab-bar current="home" />

    <view class="viewer" v-if="viewerOn" @tap="closeViewer">
      <image class="viewer-img" :src="viewerUrl" mode="aspectFit" />
      <view class="viewer-foot">
        <text class="viewer-year">{{ viewerYear }}</text>
        <text class="viewer-meta">{{ viewerMeta }}</text>
      </view>
      <view class="viewer-del" @tap.stop="deleteCurrent">删除这张</view>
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
 * 首页：只回答两个问题——"今天看什么"和"我有什么"。
 * 不在这里放浏览（交给时间线）和设置（交给我的），避免变成一个什么都有、什么都不精的页面。
 * 那年今日直接嵌在这里，不跳转 —— 否则"打开即内容"就变成了"打开点击再内容"。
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

async function load() {
  loading.value = true
  errorMsg.value = ''
  try {
    await ensureDevice()
    const [mem, yearsResp, tl] = await Promise.all([
      api.memoryToday(),
      api.years(),
      api.timeline('', 12)
    ])
    empty.value = !!mem.empty
    fallbackDay.value = mem.fallbackDay || ''
    yearsAgo.value = mem.yearsAgo || 0
    cards.value = (mem.items || []).map((it) => ({
      id: it.id, day: it.day, city: it.city, url: thumbUrl(it.id)
    }))

    total.value = yearsResp.total || 0
    rollTo(total.value)
    const ys = yearsResp.years || []
    oldestYear.value = ys.length ? ys[ys.length - 1].year : ''

    // "很久没看了"：取时间线里靠后的几张（跳过回忆里已出现的那张）
    const firstId = cards.value.length ? cards.value[0].id : null
    oldOnes.value = (tl.items || [])
      .filter((it) => it.id !== firstId)
      .slice(0, 8)
      .map((it) => ({ id: it.id, day: it.day, url: thumbUrl(it.id) }))
  } catch (e) {
    errorMsg.value = e.message
  } finally {
    loading.value = false
  }
}

/** 数字滚动：600ms 缓出。只在数字变大时跑，返回页面不重复拨动（避免每次都"数一遍"）。 */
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

onShow(load)

/* ---------------- 大图 ---------------- */
const viewerOn = ref(false)
const viewerUrl = ref('')
const viewerYear = ref('')
const viewerMeta = ref('')
const viewerIdx = ref(-1)

function openViewer(i) {
  viewerIdx.value = i
  const list = cards.value.concat(oldOnes.value)
  const item = list[i]
  if (!item) return
  viewerUrl.value = item.url
  viewerYear.value = `${yearOf(item.day)}年${humanDay(item.day)}`
  viewerMeta.value = `${item.city || '未知地点'} · ${i + 1}/${list.length}`
  viewerOn.value = true
}
function closeViewer() {
  viewerOn.value = false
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
  background-color: $pr-bg;
  padding-bottom: 96px;
  box-sizing: border-box;
}

.head {
  padding: 56px $pr-gap-page 18px;
}

/* 入场档位：每档 60ms，A2 的仪式感全靠这个 */
.anim0 { @include fade-up(0); }
.anim1 { @include fade-up(1); }
.anim2 { @include fade-up(2); }
.anim3 { @include fade-up(3); }
.anim4 { @include fade-up(5); }

/* 骨架屏 */
.sk-wrap { padding: 6px $pr-gap-page 0; }
.sk { @include skeleton; border-radius: 10px; }
.sk-line { height: 14px; margin-bottom: 10px; }
.w60 { width: 60%; }
.w30 { width: 30%; margin-top: 22px; }
.sk-hero { @include skeleton; height: 46vh; border-radius: $pr-r-lg; margin-top: 14px; }
.sk-row { display: flex; gap: 8px; margin-top: 14px; }
.sk-thumb { flex: 0 0 104px; width: 104px; height: 132px; border-radius: 12px; }
.greet {
  display: block;
  font-size: 30px;
  font-weight: 600;
  letter-spacing: -0.5px;
  color: $pr-text;
}
.date {
  display: block;
  margin-top: 6px;
  font-size: 13px;
  color: $pr-text-dim;
  letter-spacing: 0.5px;
}
.stat {
  display: block;
  margin-top: 14px;
  font-size: 13px;
  line-height: 1.6;
  color: #8a8a93;
}

.hint {
  padding: 20px $pr-gap-page;
  font-size: 14px;
  color: $pr-text-dim;
}
.retry {
  margin-left: 8px;
  color: $pr-film;
}

/* 那年今日 */
.mem-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 6px $pr-gap-page 0;
}
.mem-title {
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.3px;
  color: $pr-film;
}
.mem-more {
  font-size: 12px;
  color: #6b6b74;
}
.mem-sub {
  display: block;
  padding: 6px $pr-gap-page 0;
  font-size: 12px;
  color: $pr-text-dim;
}

.hero-card {
  position: relative;
  margin: 12px $pr-gap-page 0;
  height: 46vh;
  border-radius: $pr-r-lg;
  overflow: hidden;
  background-color: #12131a;
  border: 1px solid $pr-line;
}
.hero-img {
  width: 100%;
  height: 100%;
}
.hero-tag {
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
.hero-foot {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 40px 16px 14px;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.72) 70%);
}
.hero-day {
  display: block;
  font-size: 15px;
  font-weight: 600;
  color: #f2f0eb;
}
.hero-city {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  color: #b9b7b2;
}

.empty-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-style: dashed;
  @include press(0.995);
}
.empty-title {
  margin-top: 22px;
  font-size: 16px;
  font-weight: 600;
  color: #e2e0db;
}
.empty-sub {
  margin-top: 8px;
  font-size: 12px;
  color: #6b6b74;
}
.empty-btn {
  margin-top: 20px;
  padding: 11px 26px;
  font-size: 14px;
  font-weight: 600;
  color: #160a05;
  background-color: $pr-action;
  border-radius: 14px;
  @include press(0.97);
}

/* 胶片框：两条齿孔边 + 一个空窗，纯 CSS 画出"这里本该有张照片" */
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
  opacity: 0.9;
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

/* 很久没看了 */
.row-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 26px $pr-gap-page 10px;
}
.row-title {
  font-size: 15px;
  font-weight: 600;
  color: $pr-text;
}
.row-more {
  font-size: 12px;
  color: #6b6b74;
}
.strip {
  white-space: nowrap;
  padding-left: $pr-gap-page;
}
.strip-inner {
  display: flex;
  gap: 8px;
  padding-right: $pr-gap-page;
}
.thumb {
  position: relative;
  flex: 0 0 104px;
  width: 104px;
  height: 132px;
  border-radius: 12px;
  overflow: hidden;
  background-color: #12131a;
  border: 1px solid $pr-line;
}
.thumb-img {
  width: 100%;
  height: 100%;
}
.thumb-year {
  position: absolute;
  left: 6px;
  bottom: 6px;
  font-size: 10px;
  color: #e8b96b;
  background: rgba(0, 0, 0, 0.55);
  padding: 1px 5px;
  border-radius: 6px;
}

/* 快入口 */
.actions {
  padding: 24px $pr-gap-page 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.action {
  padding: 16px;
  border-radius: $pr-r-md;
  background-color: #14151b;
  border: 1px solid $pr-line;
}
.a-title {
  display: block;
  font-size: 15px;
  font-weight: 600;
  color: $pr-text;
}
.a-sub {
  display: block;
  margin-top: 5px;
  font-size: 12px;
  color: #6b6b74;
}

/* 大图 */
.viewer {
  position: fixed;
  left: 0; right: 0; top: 0; bottom: 0;
  z-index: 100;
  background-color: #000;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.viewer-img {
  position: absolute;
  left: 0; top: 0;
  width: 100%; height: 100%;
}
.viewer-foot {
  position: relative;
  z-index: 2;
  padding: 90px 24px 40px;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.7) 60%);
}
.viewer-year {
  display: block;
  font-size: 14px;
  font-weight: 600;
  color: $pr-film;
}
.viewer-meta {
  display: block;
  margin-top: 6px;
  font-size: 12px;
  color: #bfbdb8;
}
.viewer-del {
  position: absolute;
  left: 24px;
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
  top: 52px; right: 18px;
  z-index: 3;
  width: 34px; height: 34px;
  line-height: 32px; text-align: center;
  border-radius: 50%;
  background-color: rgba(255, 255, 255, 0.1);
  color: #fff; font-size: 20px;
}
</style>
