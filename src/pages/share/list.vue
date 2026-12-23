<template>
  <view class="page">
    <view class="head">
      <view class="head-main">
        <view class="head-rule"></view>
        <view class="head-top">
          <text class="legend">我的分享</text>
          <text class="legend-num">{{ items.length ? items.length + ' 条' : '' }}</text>
        </view>
        <text class="title">给出去的只读链接</text>
      </view>
      <view class="close" @tap="back">
        <view class="x x-a"></view>
        <view class="x x-b"></view>
      </view>
    </view>

    <view class="hint">
      <text class="hint-t">链接 7 天后自动失效；不用了就在这里撤销，别人立刻打不开</text>
    </view>

    <!-- 加载：排线占位 -->
    <view v-if="loading && !items.length" class="sk-list">
      <view class="sk-row" v-for="n in 3" :key="'sk' + n">
        <view class="sk-win"></view>
        <view class="sk-main">
          <view class="sk-line sk-line-a"></view>
          <view class="sk-line sk-line-b"></view>
        </view>
      </view>
    </view>

    <view v-else-if="errorMsg" class="err-wrap">
      <pr-error :msg="errorMsg" @retry="reload" />
    </view>

    <!-- 空态：空白印相 -->
    <view v-else-if="!items.length" class="empty">
      <view class="blank-print">
        <view class="plus plus-h"></view>
        <view class="plus plus-v"></view>
      </view>
      <view class="empty-body">
        <text class="empty-title">你还没有分享过照片</text>
        <text class="empty-sub">在时间线里点开一张，底部的「分享」能合成一张卡片，也能给出一条只读链接</text>
        <view class="empty-btn" @tap="goTimeline">去时间线挑一张</view>
      </view>
    </view>

    <scroll-view v-else class="sl" scroll-y :show-scrollbar="false">
      <view class="item" v-for="it in items" :key="it.key" :class="{ dead: !it.active }">
        <view class="item-win">
          <pr-image class="item-img" :src="it.url" :filter="it.filterCss" mode="aspectFill" />
        </view>

        <view class="item-main">
          <view class="item-top">
            <text class="item-day">{{ it.dayText }}</text>
            <text class="item-state" :class="{ off: !it.active }">{{ it.stateText }}</text>
          </view>

          <text class="item-cap" v-if="it.caption">{{ it.caption }}</text>

          <view class="item-acts" v-if="it.active">
            <text class="act act-copy" @tap.stop="copyLink(it)">复制链接</text>
            <text class="act act-del" @tap.stop="revoke(it)">撤销</text>
          </view>
        </view>
      </view>

      <view class="end">
        <view class="end-rule"></view>
        <text class="end-t">已失效的链接会留在这里，方便你确认它确实关了</text>
      </view>
    </scroll-view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import PrImage from '@/components/pr-image.vue'
import PrError from '@/components/pr-error.vue'
import { BASE_URL } from '@/config'
import { thumbUrl, getToken, ensureDevice, shareMine, shareRevoke, shareLinkOf } from '@/api'
import { filterCss } from '@/utils/filters'

/**
 * 我的分享（二级页 · 无 tab-bar）：列出给出去过的只读链接，能复制、能撤销。
 *
 * <p>`/api/share/mine` **不过滤** revoked / 过期的行 —— 失效的照旧显示（状态位写「已失效」），
 * 只是不再给「复制链接 / 撤销」两个操作：不让人对着一条已经打不开的链接反复点。</p>
 *
 * <p>剩余天数由 `expiresAt`（`yyyy-MM-dd HH:mm:ss`，本地时区）现算：向上取整、至少 1 天 ——
 * 不依赖后端再给一个「剩余天数」字段，也不写本地定时器。</p>
 *
 * <p>布局硬约束同时间线 / 挑照片页：根 `.page` 定死 `height:100vh; overflow:hidden`，
 * 内部 scroll-view `flex:1; min-height:0` 自己滚。</p>
 */
const loading = ref(true)
const errorMsg = ref('')
const items = ref([])
/** 撤销中：key 集合（防连点） */
const revoking = ref('')

function toast(msg) {
  uni.showToast({ title: msg, icon: 'none' })
}

/** `yyyy-MM-dd HH:mm:ss` → Date（iOS 的 Date 不认带空格的写法，必须自己拆） */
function parseTime(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/.exec(String(s || ''))
  if (!m) return null
  return new Date(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    Number(m[6] || 0)
  )
}

/** 剩 N 天：向上取整，至少 1（还在 active 里就别说「剩 0 天」） */
function daysLeft(expiresAt) {
  const t = parseTime(expiresAt)
  if (!t) return 1
  const ms = t.getTime() - Date.now()
  return Math.max(1, Math.ceil(ms / 86400000))
}

/** 日期：`2018.2.10`（读数走等宽） */
function dayText(day) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(day || ''))
  if (!m) return String(day || '')
  return `${m[1]}.${Number(m[2])}.${Number(m[3])}`
}

function stateText(it) {
  if (!it.active) return '已失效'
  return `剩 ${daysLeft(it.expiresAt)} 天 · 浏览 ${Number(it.viewCount) || 0} 次`
}

function mapItems(list) {
  return (list || [])
    .filter((it) => it && it.key)
    .map((it) => ({
      key: it.key,
      photoId: it.photoId,
      url: thumbSrcOf(it),
      // ShareItem 契约（2026-12-23c 起）带 filterId/filterVersion/filterStrength（原片时省略）；
      // 缺省 = 原片 ''（与时间线同一条 css）
      filterCss: filterCss(it.filterId, it.filterVersion, it.filterStrength),
      dayText: dayText(it.day),
      caption: String(it.caption || '').trim(),
      active: !!it.active,
      expiresAt: it.expiresAt,
      viewCount: it.viewCount,
      // 状态行文案（「剩 N 天 · 浏览 K 次」/「已失效」）——模板绑的是属性，必须在这里算出来
      stateText: stateText(it)
    }))
}

/**
 * 缩略图地址：优先用现成的 thumbUrl() helper（BASE_URL + /api/photo/{id}/thumb?t=令牌）——
 * <image src> 带不了请求头，令牌只能走 ?t=。后端若没给 photoId，退回它给的 thumbUrl 相对路径。
 */
function thumbSrcOf(it) {
  if (it && it.photoId) return thumbUrl(it.photoId)
  const p = (it && it.thumbUrl) || ''
  if (!p || /^https?:\/\//i.test(p)) return p
  const token = getToken()
  const full = BASE_URL + (p.charAt(0) === '/' ? p : '/' + p)
  return full + (full.indexOf('?') >= 0 ? '&' : '?') + 't=' + encodeURIComponent(token || '')
}

async function reload() {
  loading.value = true
  errorMsg.value = ''
  try {
    await ensureDevice()
    const res = (await shareMine()) || {}
    items.value = mapItems(res.items)
  } catch (e) {
    errorMsg.value = (e && e.message) || '加载失败'
    items.value = []
  } finally {
    loading.value = false
  }
}

onShow(reload)

/* ---------------- 复制链接 ---------------- */

function copyLink(it) {
  if (!it || !it.key) return
  const link = shareLinkOf(it.key)
  uni.setClipboardData({
    data: link,
    success() {
      toast('链接已复制，7 天内可看')
    },
    fail() {
      toast('复制失败，请重试')
    }
  })
}

/* ---------------- 撤销 ---------------- */

function revoke(it) {
  if (!it || !it.key || revoking.value) return
  uni.showModal({
    title: '撤销这个分享？',
    content: '撤销后这条链接立刻失效，别人再也打不开。已经看过的次数会留下记录。',
    confirmText: '撤销',
    confirmColor: '#ff6b5e',
    cancelText: '取消',
    success: async (r) => {
      if (!r.confirm) return
      revoking.value = it.key
      try {
        await shareRevoke(it.key)
        toast('已撤销')
        await reload()
      } catch (e) {
        toast((e && e.message) || '撤销失败')
      } finally {
        revoking.value = ''
      }
    }
  })
}

/* ---------------- 导航 ---------------- */

function goTimeline() {
  // 时间线不是原生 tabBar 页（本项目的底栏是自绘的 tab-bar.vue，切页走 redirectTo）——
  // 所以这里用 redirectTo，不用 switchTab（没有 tabBar 配置时 switchTab 必然失败）
  uni.redirectTo({ url: '/pages/timeline/index' })
}

function back() {
  // 优先原路返回（从「我的」进来就回「我的」）；直接打开 / 刷新时页面栈只有 1 层 →
  // H5 上 navigateBack 静默无效，显式 redirectTo 兜底回「我的」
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
  /* 定死高度让 scroll-view 自己滚（同上：min-height 会把容器撑高） */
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
  padding: 30px $gutter 12px;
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
}
/* 返回：方纸片 + 两笔画 ×（与挑照片页同一个做法） */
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

.hint {
  padding: 0 $gutter 12px;
}
.hint-t {
  display: block;
  font-size: 12px;
  line-height: 1.6;
  color: $z7;
}

/* ---------------- 骨架 ---------------- */
.sk-list {
  flex: 1;
  min-height: 0;
  padding: 0 $gutter;
}
.sk-row {
  display: flex;
  gap: 12px;
  padding: 14px 0;
  border-top: 1px solid $z4;
}
.sk-win {
  flex: 0 0 auto;
  width: 60px;
  height: 60px;
  @include hatch-skeleton;
}
.sk-main {
  flex: 1 1 auto;
  min-width: 0;
}
.sk-line {
  height: 12px;
  @include hatch-skeleton;
}
.sk-line-a {
  width: 56%;
}
.sk-line-b {
  width: 34%;
  margin-top: 12px;
}

.err-wrap {
  padding: 0 $gutter;
}

/* ---------------- 空态：空白印相 ---------------- */
.empty {
  padding: 26px $gutter 0;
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
  line-height: 1.7;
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
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);
  @include press(0.97);
}

/* ---------------- 列表 ---------------- */
.sl {
  flex: 1;
  min-height: 0;
  padding: 0 $gutter;
  box-sizing: border-box;
}
.item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 0;
  border-top: 1px solid $z4;

  &.dead {
    opacity: 0.62;
  }
}
.item-win {
  flex: 0 0 auto;
  width: 60px;
  height: 60px;
  overflow: hidden;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z4;
}
.item-img {
  width: 100%;
  height: 100%;
}
.item-main {
  flex: 1 1 auto;
  min-width: 0;
}
.item-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.item-day {
  @include quantity;
  flex: 0 0 auto;
  font-size: 13px;
  font-weight: 600;
  color: $z10;
}
.item-state {
  flex: 1 1 auto;
  min-width: 0;
  text-align: right;
  font-size: 11.5px;
  color: $z7;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  &.off {
    letter-spacing: 0.06em;
    color: $z6;
  }
}
.item-cap {
  display: block;
  margin-top: 6px;
  font-size: 13.5px;
  line-height: 1.5;
  color: $z9;
  overflow-wrap: break-word;
}
.item-acts {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: 8px;
}
.act {
  font-size: 12.5px;
  letter-spacing: 0.02em;
  @include press(0.96);
}
.act-copy {
  color: $mag-hi;
  border-bottom: 1px solid rgba(255, 61, 154, 0.5);
}
.act-del {
  color: $sig;
  border-bottom: 1px solid rgba(255, 107, 94, 0.5);
}

.end {
  padding: 20px 0 24px;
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
  letter-spacing: 0.06em;
  color: $z7;
}

@include reduce-motion {
  .item {
    transition-duration: 1ms;
  }
}
</style>
