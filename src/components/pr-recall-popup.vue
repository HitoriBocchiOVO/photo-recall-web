<template>
  <!-- 那年今日：暗房相纸风弹窗。遮罩点击/× 都是关，卡片上点一下不动 -->
  <view v-if="show" class="rp" @touchmove.stop.prevent>
    <view class="rp-mask" @tap="onClose"></view>
    <view class="rp-card" @tap.stop>
      <view class="rp-close" @tap.stop="onClose">
        <text class="rp-close-x">×</text>
      </view>
      <view class="rp-perf"></view>
      <view class="rp-body">
        <text class="rp-main">{{ yearsAgo }} 年前的今天</text>
        <text class="rp-sub">{{ subText }}</text>
        <view class="rp-btn" @tap.stop="onView">
          <text class="rp-btn-t">点击查看</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue'

/**
 * 首页「那年今日」回忆弹窗（每日一次，由服务端 Redis 原子占位决定 show）。
 *
 * <p>纯展示组件：不请求接口、不自带逻辑判断；show=false 时整个组件不渲染（v-if）。
 * 文案口径由后端算好（yearsAgo / city / count），这里只做拼装与兜底。</p>
 */
const props = defineProps({
  show: { type: Boolean, default: false },
  yearsAgo: { type: Number, default: 0 },
  city: { type: String, default: '' },
  count: { type: Number, default: 0 }
})
const emit = defineEmits(['close', 'view'])

/** 次行：有地点说在哪拍的，没地点（后端返回 null/空串）就只说张数 */
const subText = computed(() => {
  const city = props.city || ''
  const n = props.count || 0
  return city ? `你在${city}拍了 ${n} 张照片` : `你拍了 ${n} 张照片`
})

function onClose() {
  emit('close')
}
function onView() {
  emit('view')
}
</script>

<style scoped lang="scss">
/* 层级：tab-bar(50) / pr-viewer(100) / pr-filter-sheet(120) 之上 */
.rp {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 130;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 28px;
  box-sizing: border-box;
  @include page-in;
}

/* 暗场遮罩：和抽屉一样用 Z0，不用半透明黑以外的颜色 */
.rp-mask {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  background-color: $z0;
  opacity: 0.82;
}

/* 相纸：纸面 + 纤维，让卡片像一张真印出来的纸 */
.rp-card {
  position: relative;
  width: 100%;
  max-width: 320px;
  box-sizing: border-box;
  background-color: $paper;
  @include paper-fiber;
  box-shadow:
    inset 0 0 0 1px $rule-paper,
    0 18px 44px rgba(0, 0, 0, 0.6);
  @include settle(1);
}

/* 顶边一条底片齿孔：暗房的边 */
.rp-perf {
  width: 100%;
  background-color: $z2;
  @include film-perf(10px, 18px);
}

/* × 关闭：热区 44×44（贴卡片右上角），墨色压暗，不抢主按钮 */
.rp-close {
  position: absolute;
  right: 0;
  top: 0;
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  @include press(0.94);
}

.rp-close-x {
  font-family: $f-prose;
  font-size: 20px;
  line-height: 1;
  color: $ink-dim;
}

.rp-body {
  padding: 18px 20px 20px;
}

/* 主行：这一年就是那句话，字号最大（右边留出 × 的热区，长文案也不压字） */
.rp-main {
  display: block;
  padding-right: 30px;
  font-size: 22px;
  line-height: 1.2;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $ink;
  @include wipe(0, 60ms);
}

/* 次行：地点 · 张数（没地点时只有张数） */
.rp-sub {
  display: block;
  margin-top: 10px;
  font-size: 13.5px;
  line-height: 1.6;
  color: $ink-dim;
}

/* 唯一的洋红动作：去看（与首页 .empty-btn / 导入页 .primary-btn 同一套） */
.rp-btn {
  margin-top: 20px;
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: $mag;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);
  @include press(0.985);
}

.rp-btn-t {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z10;
}

@include reduce-motion {
  .rp,
  .rp-card,
  .rp-main {
    animation: none;
  }
  .rp-btn,
  .rp-close {
    transition: none;
  }
}
</style>
