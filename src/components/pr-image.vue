<template>
  <view class="pr-img">
    <!-- 排线 = 还在曝光。排线密度就是负载，不用转圈也不用灰块 -->
    <view v-if="!loaded && !failed" class="ph"></view>
    <!-- 冲印风格（预设滤镜）由父层 .tone 承担，显影（blur/饱和）留给子层 .real：
         两者都是 filter，写在同一个元素上会互相覆盖。filter 为空的照片不写 style（零开销） -->
    <view class="tone" :style="toneStyle">
      <image
        class="real"
        :class="{ on: loaded && !failed, round }"
        :src="src"
        :mode="mode"
        :lazy-load="lazy"
        @load="onLoad"
        @error="onError"
      />
    </view>
    <!-- 加载失败：排线交叉 = 冲突；字只落在纸片上，不压在排线上 -->
    <view v-if="failed" class="fail">
      <view class="fail-chip"><text class="fail-t">图片没加载出来</text></view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

/**
 * 统一的图片组件。
 *
 * <p>为什么必须抽出来：显影（blur→清晰）、失败兜底、占位这三件事，之前在几个页面各写了一套，
 * 表现不一致 —— 而"图片怎么出现"恰恰是这类产品最容易被感知的细节。</p>
 *
 * <p>只动 opacity / filter / transform，不动尺寸，低端安卓也不掉帧。</p>
 */
const props = defineProps({
  src: { type: String, default: '' },
  mode: { type: String, default: 'aspectFill' },
  round: { type: Boolean, default: false },
  lazy: { type: Boolean, default: true },
  /** 冲印风格滤镜：一条 CSS filter 链（来自 utils/filters.js 的 filterCss）；'' = 原片 */
  filter: { type: String, default: '' }
})

const loaded = ref(false)
const failed = ref(false)

/** 空 = 不写 style（原片不产生任何合成层开销） */
const toneStyle = computed(() => (props.filter ? { filter: props.filter } : null))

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
  background-color: $z3;
}

/* 滤镜层：占满 .pr-img，只包 <image class="real">；占位与失败态都在它外面 */
.tone {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
}

/* 排线占位 */
.ph {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  @include hatch-skeleton;
}

/* 显影：糊 + 灰 → 清晰 + 有颜色。这就是这世界的"加载完成"时刻（r2 拉长到 640ms）
   只动 opacity / filter / transform */
.real {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  filter: blur(18px) saturate(0.6) brightness(0.82);
  transform: scale(1.05);
  transition:
    opacity $t-develop $ease-settle,
    filter 820ms $ease-settle,
    transform 820ms $ease-settle;

  &.on {
    opacity: 1;
    filter: blur(0) saturate(1) brightness(1);
    transform: none;
  }
}

@include reduce-motion {
  .real {
    filter: none;
    transform: none;
    transition: opacity 200ms linear;

    &.on {
      filter: none;
    }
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
  background-color: $z3;
  @include crosshatch($z4, 6px);
}

.fail-chip {
  padding: 4px 8px;
  background-color: $z9;
}

.fail-t {
  font-size: 11px;
  letter-spacing: 0.06em;
  color: $ink;
}
</style>
