<template>
  <view class="pr-img" :class="{ failed }">
    <!-- 占位：图片没到时是呼吸的灰块，不是空白也不是转圈 -->
    <view v-if="!loaded && !failed" class="ph" :class="{ round }"></view>
    <image
      class="real"
      :class="{ on: loaded && !failed, round }"
      :src="src"
      :mode="mode"
      :lazy-load="lazy"
      @load="onLoad"
      @error="onError"
    />
    <view v-if="failed" class="fail">
      <text class="fail-t">图片没加载出来</text>
    </view>
  </view>
</template>

<script setup>
import { ref, watch } from 'vue'

/**
 * 统一的图片组件（今晚 Block B 的地基）。
 *
 * <p>为什么必须抽出来：显影（blur→清晰）、失败兜底、占位呼吸这三件事，
 * 之前在首页/回忆页/时间线/横滑条各写了一套，表现不一致 —— 而"图片怎么出现"
 * 恰恰是这类产品最容易被感知的细节。</p>
 *
 * <p>只动 opacity 与 filter，不动尺寸，低端安卓也不掉帧。</p>
 */
const props = defineProps({
  src: { type: String, default: '' },
  mode: { type: String, default: 'aspectFill' },
  round: { type: Boolean, default: false },
  lazy: { type: Boolean, default: true }
})

const loaded = ref(false)
const failed = ref(false)

function onLoad() {
  loaded.value = true
  failed.value = false
}

function onError() {
  failed.value = true
}

// 换图时重置状态（时间线分页、横滑切换都会复用同一个实例）
watch(
  () => props.src,
  () => {
    loaded.value = false
    failed.value = false
  }
)
</script>

<style scoped lang="scss">
.pr-img {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: #12131a;
}

.ph {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  @include skeleton;
}

.real {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  filter: blur(14px);
  transform: scale(1.03);
  transition: opacity $t-slow $ease-out, filter $t-slow $ease-out, transform $t-slow $ease-out;

  &.on {
    opacity: 1;
    filter: blur(0);
    transform: none;
  }
}

.round {
  border-radius: 50%;
}

.fail {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #14151b;
  border: 1px dashed #2a2b35;
}
.fail-t {
  font-size: 11px;
  color: #5d5d66;
}
</style>
