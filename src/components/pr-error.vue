<template>
  <view class="err">
    <!-- 两组排线交叉 90° = 冲突。这是这世界里"出错"的画法，不靠颜色 -->
    <view class="plate">
      <view class="plate-slot"></view>
    </view>
    <text class="err-title">连不上服务器</text>
    <text class="err-sub">{{ msg || '检查一下网络，或者后端还没起来' }}</text>
    <view class="err-btn" @tap="$emit('retry')">重试</view>
  </view>
</template>

<script setup>
/**
 * 错误态（E5）：断网 / 后端挂掉时给一句人话 + 一个重试按钮，不是空白页也不是灰字。
 * 视觉沿用同一套排线语法：加载是单组排线，出错是两组排线交叉（冲突）。
 */
defineProps({
  msg: { type: String, default: '' }
})
defineEmits(['retry'])
</script>

<style scoped lang="scss">
.err {
  padding: 56px $gutter 40px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  @include settle(0);
}

.plate {
  position: relative;
  width: 104px;
  height: 60px;
  background-color: $z3;
  @include crosshatch($z5, 6px);
  box-shadow: inset 0 0 0 1px $z4;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* 中间一条没被划到的纸缝：冲突里留一条干净的路 */
.plate-slot {
  width: 34px;
  height: 52px;
  background-color: $z1;
  box-shadow: inset 0 0 0 1px $z4;
}

.err-title {
  margin-top: 22px;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z9;
}

.err-sub {
  margin-top: 8px;
  max-width: 280px;
  font-size: 13px;
  line-height: 1.7;
  color: $text-mid;
}

.err-btn {
  margin-top: 22px;
  height: 46px;
  padding: 0 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z10;
  background-color: $mag;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);
  @include press(0.97);
}
</style>
