<template>
  <view v-if="rendered" class="pv" @touchmove.stop.prevent>
    <view class="pv-bg" :class="{ on: active }" @tap="onClose" />
    <view class="pv-stage" :class="{ on: active }" :style="active ? null : stageStyle">
      <pr-image class="pv-img" :src="src" mode="aspectFit" :lazy="false" :filter="filter" />
    </view>
    <view class="pv-foot" :class="{ on: active }">
      <slot name="foot" />
    </view>
    <view class="pv-close" :class="{ on: active }" @tap.stop="onClose">
      <view class="x x-a" />
      <view class="x x-b" />
    </view>
  </view>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue'
import PrImage from '@/components/pr-image.vue'
import { viewport } from '@/utils/flip'

/**
 * 大图查看器（E1）：从缩略图原位放大、关闭缩回原位，不是黑屏硬切。
 *
 * <p>做法：把整屏的舞台用 transform 摆回缩略图的位置和大小（translate + 非等比 scale），
 * 然后过渡到 transform:none。只动 transform / opacity，不动 width/height，
 * 低端安卓也不掉帧。</p>
 *
 * <p>r2 修了一个 r1 的隐藏 bug：内联 style 的优先级高于 class，`:style="stageStyle"` 一直挂着
 * 会把 `.on { transform: none }` 压住 —— 大图卡在"缩略图大小"，FLIP 永远到不了终点。
 * 现在打开后撤掉内联 style（active 时绑 null），transform 由 class 接管；关闭时再挂回去。</p>
 *
 * <p>为什么非等比 scale 是能接受的：缩略图是 aspectFill 裁过的、大图是 aspectFit 完整图，
 * 两者的宽高比本来就不同；360ms 内从"缩略图大小"过渡到"整屏"，观感上是照片从原位展开。</p>
 */
const props = defineProps({
  show: { type: Boolean, default: false },
  src: { type: String, default: '' },
  /** 缩略图的视口矩形 { cx, cy, w, h }；为 null 时退化为居中淡入 */
  from: { type: Object, default: null },
  /** 冲印风格滤镜：只套在照片上（外框 / 背景 / 底栏不套）；'' = 原片 */
  filter: { type: String, default: '' }
})
const emit = defineEmits(['close'])

const rendered = ref(false)
const active = ref(false)
const stageStyle = ref({})
let timer = null

function startStyle() {
  const from = props.from
  if (!from) return {}
  const vp = viewport()
  const sx = Math.max(0.12, from.w / vp.w)
  const sy = Math.max(0.12, from.h / vp.h)
  const dx = from.cx - vp.w / 2
  const dy = from.cy - vp.h / 2
  return { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }
}

watch(
  () => props.show,
  async (v) => {
    clearTimeout(timer)
    if (v) {
      // 先落初始帧，下一帧再打开 transition，否则两段样式同一帧下发不会触发过渡
      stageStyle.value = startStyle()
      rendered.value = true
      active.value = false
      await nextTick()
      timer = setTimeout(() => {
        active.value = true
      }, 30)
    } else if (rendered.value) {
      active.value = false
      timer = setTimeout(() => {
        rendered.value = false
      }, 380)
    }
  }
)

function onClose() {
  emit('close')
}
</script>

<style scoped lang="scss">
.pv {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 100;
}

/* 遮罩 = Z0（最深一级），不是半透明玻璃；中间一点安全灯，让照片像贴在灯箱上 */
.pv-bg {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background-color: $z0;
  background-image: radial-gradient(
    70% 42% at 50% 42%,
    rgba(255, 84, 56, 0.06) 0%,
    rgba(255, 84, 56, 0) 72%
  );
  opacity: 0;
  transition: opacity 300ms $ease-out;

  &.on {
    opacity: 1;
  }
}

.pv-stage {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  transform-origin: 50% 50%;
  opacity: 0.5;
  transition: transform 360ms $ease-settle, opacity 320ms $ease-settle;

  &.on {
    transform: none;
    opacity: 1;
  }
}

.pv-img {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
}

.pv-foot {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2;
  opacity: 0;
  transition: opacity 260ms $ease-out 80ms;

  &.on {
    opacity: 1;
  }
}

/* 关闭：一张方纸片 + 两笔画的 ×（不用字体字符当图标） */
.pv-close {
  position: absolute;
  top: 48px;
  right: 14px;
  z-index: 3;
  width: 40px;
  height: 40px;
  background-color: $z9;
  opacity: 0;
  transition: opacity 260ms $ease-out 80ms;
  @include press(0.94);

  &.on {
    opacity: 1;
  }
}

.x {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 15px;
  height: 1.4px;
  background-color: $ink;
}

.x-a {
  transform: translate(-50%, -50%) rotate(45deg);
}

.x-b {
  transform: translate(-50%, -50%) rotate(-45deg);
}

@include reduce-motion {
  .pv-bg,
  .pv-stage,
  .pv-foot,
  .pv-close {
    transition-duration: 1ms;
  }
  .pv-stage {
    transform: none;
    opacity: 1;
  }
}
</style>
