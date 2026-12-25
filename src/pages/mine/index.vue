<template>
  <view class="page">
    <view class="head">
      <view class="head-rule"></view>
      <view class="head-top">
        <text class="legend">档案</text>
        <text class="legend">{{ yearNow }}</text>
      </view>
      <text class="title">我的</text>
      <text class="sub">这个 App 只有一件事：让你回头看</text>
    </view>

    <!-- 账号区：未注册 → 「注册 / 登录」；已注册 → 昵称（无则用户名）+「账号与资料」
         注意：me 没回来之前（meReady=false）账号区不可点、且中性展示 —— 否则已注册用户会短暂看到
         「还没有账号」并被带进登录页（那个页再点注册会拿到「已登录账号，请先退出后再注册」）。 -->
    <view class="acct">
      <view class="acct-row" @tap="goAcct">
        <view class="acct-ava" v-if="meReady && registered && avaUrl">
          <image class="acct-img" :src="avaUrl" mode="aspectFill" />
        </view>
        <view class="acct-main">
          <text class="acct-t">{{ acctTitle }}</text>
          <text class="acct-s">{{ acctSub }}</text>
        </view>
        <text class="acct-act" v-if="meReady && !registered">注册 / 登录</text>
        <view class="chev" v-else-if="meReady"></view>
      </view>
    </view>

    <!-- 曝光日志：三个大数字就是这页的主体 -->
    <view class="stats">
      <view class="stat-total">
        <text class="stat-big">{{ total }}</text>
        <text class="stat-unit">张照片</text>
      </view>
      <view class="stat-grid">
        <view class="stat-cell">
          <text class="cell-v">{{ oldestYear || '—' }}</text>
          <text class="cell-k">最早的一年</text>
        </view>
        <view class="stat-cell">
          <text class="cell-v">{{ estimate }}</text>
          <text class="cell-k">占用（估算）</text>
        </view>
      </view>
      <text class="stats-note">按每张缩略图约 150KB 估算；原图不在服务器上</text>
    </view>

    <!-- 两条记录行 -->
    <view class="rows">
      <view class="row" @tap="goImport">
        <view class="row-main">
          <text class="row-t">导入照片</text>
          <text class="row-s">只上传缩略图，命中重复的一个字节都不传</text>
        </view>
        <view class="chev"></view>
      </view>
      <view class="row" @tap="goTimeline">
        <view class="row-main">
          <text class="row-t">全部时间线</text>
          <text class="row-s">按年翻所有的过去</text>
        </view>
        <view class="chev"></view>
      </view>
      <view class="row" @tap="goPlaces">
        <view class="row-main">
          <text class="row-t">按地点回顾</text>
          <text class="row-s">按导入时所在的省市归类</text>
        </view>
        <view class="chev"></view>
      </view>
      <view class="row" @tap="goYearbook">
        <view class="row-main">
          <text class="row-t">年度印样</text>
          <text class="row-s">把一年印成一张样片</text>
        </view>
        <view class="chev"></view>
      </view>
      <view class="row" @tap="goFamily">
        <view class="row-main">
          <text class="row-t">家庭共享</text>
          <text class="row-s">和家人把挑出来的照片放到一起看</text>
        </view>
        <view class="chev"></view>
      </view>
      <view class="row" @tap="goShareList">
        <view class="row-main">
          <text class="row-t">我的分享</text>
          <text class="row-s">给出去的是只读链接，7 天后自动失效</text>
        </view>
        <view class="chev"></view>
      </view>
    </view>

    <view class="block">
      <text class="block-t">你的数据</text>
      <text class="block-p">
        照片只存在你自己的账号里，不会出现在任何公开位置；本机不保留上传记录之外的副本。
      </text>
    </view>

    <view class="block">
      <view class="block-head">
        <text class="block-t">还没做的</text>
        <text class="block-lead">先写在这里，不假装有</text>
      </view>
      <view class="pending" :class="{ first: i === 0 }" v-for="(t, i) in todos" :key="'t' + i">
        <text class="pending-t">{{ t.t }}</text>
        <text class="pending-tag">{{ t.s }}</text>
      </view>
    </view>

    <text class="version">photo-recall 0.1.0 · 开发版</text>

    <tab-bar current="mine" />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import TabBar from '@/components/tab-bar.vue'
import { api, ensureDevice, avatarSrc } from '@/api'

/**
 * 我的：只放"我的数据"和"还没做的"。
 * 不放主题切换、不放推送开关这类没有实际支撑的假开关 —— 有开关没效果比没有更伤信任。
 *
 * r2：从"白底文档表格"改成一张暗房档案 —— 三个大数字直接落在暗场上当主体，
 * 说明文字收短；"还没做的"用克制的未实现标注，不做成 TODO 清单。
 */
const total = ref(0)
const oldestYear = ref('')
const yearNow = new Date().getFullYear()

/* 账号区：只读一次 /api/user/me（失败静默，按未注册展示） */
const me = ref({ id: 0, registered: false })
/** me 是否已出结果（成功或失败都算）：未就绪前账号区不可点、显示中性文案，避免把已注册用户带进登录页 */
const meReady = ref(false)
const registered = computed(() => !!me.value.registered)
/** 已注册时显示昵称，没设昵称就用用户名 */
const acctName = computed(() => me.value.nickname || me.value.username || '')
const avaUrl = computed(() => avatarSrc(me.value.avatarUrl))
/** 中性占位（me 未就绪时）：照这页其它空值的写法用「—」，不闪「还没有账号」 */
const acctTitle = computed(() => {
  if (!meReady.value) return '—'
  return registered.value ? acctName.value : '还没有账号'
})
const acctSub = computed(() => {
  if (!meReady.value) return ''
  return registered.value ? '账号与资料' : '注册后换手机也能看到这些照片'
})

/** 还没做的：每一项都带状态标注，不动用红绿，也不打成待办清单 */
const todos = [
  { t: '按人物归类（不做人脸识别）', s: '未实现' }
]

const estimate = computed(() => {
  if (!total.value) return '—'
  const mb = (total.value * 150) / 1024
  return mb >= 1024 ? (mb / 1024).toFixed(2) + ' GB' : mb.toFixed(0) + ' MB'
})

async function load() {
  try {
    await ensureDevice()
    // 账号区顺带拉一次 me：失败静默（不写 errorMsg、不挡 stats）。
    // 不 await，但 meReady 在 resolve/reject 都会置真，所以 stats 照常先出、
    // 账号区在 me 出结果之前不可点（见 goAcct），不会出现「已注册用户被带进登录页」的窗口。
    api.me()
      .then((u) => {
        me.value = u || { id: 0, registered: false }
      })
      .catch(() => {})
      .finally(() => {
        meReady.value = true
      })
    const r = await api.years()
    total.value = r.total || 0
    const ys = r.years || []
    oldestYear.value = ys.length ? ys[ys.length - 1].year : ''
  } catch (e) {
    total.value = 0
  }
}

onShow(load)

function goImport() {
  uni.navigateTo({ url: '/pages/import/index' })
}
function goTimeline() {
  uni.redirectTo({ url: '/pages/timeline/index' })
}
function goPlaces() {
  // 按地点回顾是二级页（无 tab-bar），用 navigateTo 而不是 redirectTo
  uni.navigateTo({ url: '/pages/place/index' })
}

function goYearbook() {
  // 年度印样同样是二级页（无 tab-bar）
  uni.navigateTo({ url: '/pages/yearbook/index' })
}

function goFamily() {
  // 家庭共享同样是二级页（无 tab-bar）
  uni.navigateTo({ url: '/pages/family/index' })
}

function goShareList() {
  // 我的分享同样是二级页（无 tab-bar）
  uni.navigateTo({ url: '/pages/share/list' })
}

/** 账号区入口：未注册进登录页（登录 / 注册同页），已注册进「账号与资料」；
 *  me 还没出结果前不响应点击（否则已注册用户会被带进登录页）。 */
function goAcct() {
  if (!meReady.value) return
  uni.navigateTo({ url: registered.value ? '/pages/account/index' : '/pages/login/index' })
}
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background-color: $field;
  @include safelight(86%, 0%, 48%);
  background-size: 100% 340px;
  background-repeat: no-repeat;
  padding: 30px $gutter 96px;
  box-sizing: border-box;
}

/* ---------------- 抬头 ---------------- */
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
.title {
  display: block;
  margin-top: 16px;
  font-size: 26px;
  line-height: 1.15;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: $z10;
}
.sub {
  display: block;
  margin-top: 7px;
  font-size: 13px;
  color: $text-mid;
}

/* ---------------- 账号区（head 之后、stats 之前） ---------------- */
.acct {
  margin-top: 18px;
  border-top: 1px solid $z4;
}
.acct-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 58px;
  padding: 10px 2px;
  border-bottom: 1px solid $z4;
  @include press(0.995);
}
.acct-ava {
  flex: 0 0 auto;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  overflow: hidden;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z4;
}
.acct-img {
  width: 100%;
  height: 100%;
  display: block;
  border-radius: 50%;
}
.acct-main {
  flex: 1 1 auto;
  min-width: 0;
}
.acct-t {
  display: block;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: $z9;
}
.acct-s {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: $text-mid;
}
/* 未注册时这里是唯一主动作：洋红只出现在它身上 */
.acct-act {
  flex: 0 0 auto;
  font-size: 12.5px;
  font-weight: 600;
  color: $mag-hi;
}

/* ---------------- 曝光日志：三个大数字 ---------------- */
.stats {
  margin-top: 20px;
  padding-top: 14px;
  border-top: 1px solid $z4;
}
.stat-total {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.stat-big {
  @include quantity;
  font-size: 76px;
  line-height: 0.86;
  font-weight: 600;
  letter-spacing: -0.04em;
  color: $z10;
}
.stat-unit {
  font-size: 14px;
  color: $z7;
}
.stat-grid {
  display: flex;
  margin-top: 16px;
  border-top: 1px solid $z4;
}
.stat-cell {
  flex: 1 1 0;
  min-width: 0;
  padding: 14px 0 0;
}
.stat-cell + .stat-cell {
  border-left: 1px solid $z4;
  padding-left: 14px;
}
.cell-v {
  display: block;
  @include quantity;
  font-size: 30px;
  line-height: 1;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: $z9;
}
.cell-k {
  display: block;
  margin-top: 8px;
  font-size: 11px;
  letter-spacing: 0.1em;
  color: $z7;
}
.stats-note {
  display: block;
  margin-top: 10px;
  font-size: 12px;
  line-height: 1.7;
  color: $z7;
}

/* ---------------- 记录行 ---------------- */
.rows {
  margin-top: 22px;
  border-top: 1px solid $z4;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 60px;
  padding: 11px 2px;
  border-bottom: 1px solid $z4;
  @include press(0.995);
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
}
.row-s {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: $text-mid;
}
.chev {
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  border-right: 1.2px solid $z7;
  border-top: 1.2px solid $z7;
  transform: rotate(45deg);
}

/* ---------------- 说明块 ---------------- */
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
.block-p {
  display: block;
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 1.7;
  color: $text-mid;
}

/* 还没做的：一条一条写清楚，右边挂一个克制的状态标注 */
.pending {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-top: 1px solid $z4;

  &.first {
    margin-top: 10px;
  }
  &:last-of-type {
    border-bottom: 1px solid $z4;
  }
}
.pending-t {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: $z7;
}
.pending-tag {
  flex: 0 0 auto;
  padding: 3px 7px;
  font-size: 11px;
  line-height: 1.2;
  letter-spacing: 0.06em;
  color: $z7;
  box-shadow: inset 0 0 0 1px $z5;
  white-space: nowrap;
}

.version {
  display: block;
  margin-top: 30px;
  text-align: center;
  @include legend;
  font-size: 11px;
  color: $z7;
}
</style>
