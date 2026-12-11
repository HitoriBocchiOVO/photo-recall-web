<template>
  <view class="page">
    <view class="head">
      <text class="title">我的</text>
      <text class="sub">这个 App 只有一件事：让你回头看</text>
    </view>

    <view class="card">
      <view class="row">
        <text class="k">照片总数</text>
        <text class="v">{{ total }} 张</text>
      </view>
      <view class="row">
        <text class="k">最早的一年</text>
        <text class="v">{{ oldestYear || '—' }}</text>
      </view>
      <view class="row">
        <text class="k">占用空间（估算）</text>
        <text class="v">{{ estimate }}</text>
      </view>
      <text class="note">按每张缩略图约 150KB 估算；原图不在服务器上</text>
    </view>

    <view class="card">
      <view class="action" @tap="goImport">
        <text class="a-title">导入照片</text>
        <text class="a-sub">只上传缩略图，命中重复的一个字节都不传</text>
      </view>
      <view class="action" @tap="goTimeline">
        <text class="a-title">全部时间线</text>
        <text class="a-sub">按年翻所有的过去</text>
      </view>
    </view>

    <view class="card">
      <text class="card-title">你的数据</text>
      <text class="note">
        照片只存在你自己的账号里，不会出现在任何公开位置；本机不保留上传记录之外的副本。
      </text>
    </view>

    <view class="card">
      <text class="card-title">还没做的（先说清楚，不假装有）</text>
      <view class="todo">· 换手机不丢数据（迁移码）—— 未实现</view>
      <view class="todo">· 一家人共享同一个回忆流 —— 未实现</view>
      <view class="todo">· 按人物/地点归类 —— 不做人脸识别，地点待定</view>
    </view>

    <text class="version">photo-recall 0.1.0 · 开发版</text>

    <tab-bar current="mine" />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import TabBar from '@/components/tab-bar.vue'
import { api, ensureDevice } from '@/api'

/**
 * 我的：只放"我的数据"和"还没做的"。
 * 不放主题切换、不放推送开关这类没有实际支撑的假开关 —— 有开关没效果比没有更伤信任。
 */
const total = ref(0)
const oldestYear = ref('')

const estimate = computed(() => {
  if (!total.value) return '—'
  const mb = (total.value * 150) / 1024
  return mb >= 1024 ? (mb / 1024).toFixed(2) + ' GB' : mb.toFixed(0) + ' MB'
})

async function load() {
  try {
    await ensureDevice()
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
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background-color: $pr-bg;
  padding: 56px $pr-gap-page 96px;
  box-sizing: border-box;
}

.head {
  padding-bottom: 20px;
}
.title {
  display: block;
  font-size: 30px;
  font-weight: 600;
  letter-spacing: -0.5px;
  color: $pr-text;
}
.sub {
  display: block;
  margin-top: 6px;
  font-size: 13px;
  color: $pr-text-dim;
}

.card {
  margin-bottom: 12px;
  padding: 18px 16px;
  border-radius: $pr-r-md;
  background-color: #14151b;
  border: 1px solid $pr-line;
}
.card-title {
  display: block;
  font-size: 14px;
  font-weight: 600;
  color: $pr-text;
  margin-bottom: 10px;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 0;
}
.k {
  font-size: 13px;
  color: #8a8a93;
}
.v {
  font-size: 14px;
  font-weight: 600;
  color: $pr-text;
}

.note {
  display: block;
  margin-top: 8px;
  font-size: 11px;
  line-height: 1.7;
  color: #5d5d66;
}

.action {
  padding: 6px 0 12px;
  border-bottom: 1px solid #1c1d24;

  &:last-child {
    border-bottom: 0;
    padding-bottom: 0;
  }
}
.a-title {
  display: block;
  font-size: 15px;
  font-weight: 600;
  color: $pr-text;
}
.a-sub {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: #6b6b74;
}

.todo {
  font-size: 12.5px;
  line-height: 1.9;
  color: #8a8a93;
}

.version {
  display: block;
  margin-top: 18px;
  text-align: center;
  font-size: 11px;
  color: #45454d;
}
</style>
