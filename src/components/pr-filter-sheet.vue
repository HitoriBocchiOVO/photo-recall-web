<template>
  <view v-if="rendered" class="fs" :class="{ on: active }" @touchmove.stop.prevent>
    <view class="fs-mask" @tap="onCancel" />
    <view class="fs-panel">
      <text class="fs-title">冲印风格</text>

      <!-- 4 格：原片 + 3 个预设。每格都是同一张 src 套各自的 css —— 纯 CSS 预览，不用 canvas -->
      <view class="fs-grid">
        <view
          class="fs-opt"
          :class="{ on: isPicked(o) }"
          v-for="o in options"
          :key="o.id || 'origin'"
          @tap="pick(o)"
        >
          <view class="fs-win">
            <image
              class="fs-img"
              :src="src"
              mode="aspectFill"
              :style="o.css ? { filter: o.css } : null"
            />
          </view>
          <view class="fs-cap">
            <text class="fs-name">{{ o.name }}</text>
            <view class="fs-tick" v-if="isPicked(o)">
              <view class="tick"></view>
            </view>
          </view>
        </view>
      </view>

      <view class="fs-acts">
        <view class="fs-btn" @tap="onCancel">
          <text class="fs-btn-t">取消</text>
        </view>
        <view class="fs-btn fs-btn-ok" :class="{ busy: saving }" @tap="onConfirm">
          <text class="fs-btn-t">确定</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, watch, onUnmounted } from 'vue'
import { api } from '@/api'
import { filterOptions } from '@/utils/filters'

/**
 * 冲印风格抽屉（P0 · 单张改 / 取消）。
 *
 * <p>非破坏性：这里只改库里那条「配方」（PUT /api/photo/{id}/filter），
 * 缩略图字节一个都不动；所以预览直接用同一张缩略图套各自 css，纯 CSS，不用 canvas。</p>
 *
 * <p>失败口径：toast 失败原因，抽屉不关、本地选中的草稿也不改 —— 屏幕上的照片不会
 * 出现「看着换了、其实没换」的假象。</p>
 *
 * <p>实现照 pr-viewer 的做法：先落初始帧再开过渡（rendered → 30ms → active），
 * 关闭时先撤 active、等过渡走完再卸载。</p>
 */
const props = defineProps({
  show: { type: Boolean, default: false },
  /** 照片 id（PUT /api/photo/{id}/filter） */
  photoId: { type: [Number, String], default: 0 },
  /** 该照片的缩略图 URL：4 格预览用同一张 */
  src: { type: String, default: '' },
  filterId: { type: String, default: '' },
  filterVersion: { type: Number, default: null }
})
const emit = defineEmits(['close', 'saved'])

const options = filterOptions()

const rendered = ref(false)
const active = ref(false)
const saving = ref(false)
/** 抽屉内的草稿选中（接口成功前不动父层状态） */
const pickedId = ref('')
const pickedVersion = ref(null)
let timer = null

/** 版本归一：后端省略字段 / 非法值 = 原片（null） */
function normVersion(v) {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * 选中判断：id 与 version 同时命中才算同一个配方。
 * 只比 id 的话，将来库里存着 (silver,2) 会把 v1 那格点亮 —— 一确定就把 v2 降级写回 v1。
 */
function isPicked(o) {
  const oid = (o && o.id) || ''
  const pid = pickedId.value || ''
  if (oid !== pid) return false
  // 原片：没有 id 就没有 version
  if (!oid) return true
  return normVersion(o.version) === normVersion(pickedVersion.value)
}

watch(
  () => props.show,
  (v) => {
    clearTimeout(timer)
    if (v) {
      pickedId.value = props.filterId || ''
      pickedVersion.value = props.filterId ? normVersion(props.filterVersion) : null
      saving.value = false
      rendered.value = true
      active.value = false
      timer = setTimeout(() => {
        active.value = true
      }, 30)
    } else if (rendered.value) {
      active.value = false
      timer = setTimeout(() => {
        rendered.value = false
      }, 260)
    }
  }
)

function pick(o) {
  if (saving.value) return
  pickedId.value = o.id || ''
  pickedVersion.value = o.id ? normVersion(o.version) : null
}

// 组件卸载时收掉未触发的过渡定时器（照 pr-viewer 的做法），别在拆掉后再写 ref
onUnmounted(() => {
  clearTimeout(timer)
})

function onCancel() {
  if (saving.value) return
  emit('close')
}

async function onConfirm() {
  if (saving.value) return
  if (!props.photoId) {
    uni.showToast({ title: '这张照片还没就位', icon: 'none' })
    return
  }
  const filterId = pickedId.value || ''
  const filterVersion = filterId ? pickedVersion.value : null
  saving.value = true
  try {
    await api.setPhotoFilter(props.photoId, filterId, filterVersion)
    uni.showToast({ title: '已换风格', icon: 'none' })
    emit('saved', { filterId, filterVersion })
    emit('close')
  } catch (e) {
    // 不关闭、不改本地状态：让人知道没换成，而不是看到一张「假换了」的图
    uni.showToast({ title: (e && e.message) || '换风格失败', icon: 'none' })
  } finally {
    saving.value = false
  }
}
</script>

<style scoped lang="scss">
/* 抽屉在大图查看器（z-index: 100）之上 */
.fs {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 120;
}

.fs-mask {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  background-color: $z0;
  opacity: 0;
  transition: opacity 260ms $ease-out;
}

.fs.on .fs-mask {
  opacity: 0.86;
}

/* 底部抽屉：暗场里的一张暗纸（Z2 墨），顶边一道 Z4 细线，只在「离开页面」处给投影 */
.fs-panel {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 18px $gutter 24px;
  background-color: $z2;
  border-top: 1px solid $z4;
  box-shadow: 0 -14px 34px rgba(0, 0, 0, 0.55);
  transform: translateY(100%);
  transition: transform 320ms $ease-settle;
}

.fs.on .fs-panel {
  transform: none;
}

.fs-title {
  display: block;
  font-size: 17px;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z10;
}

/* ---------------- 4 格选项 ---------------- */
.fs-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px 12px;
  margin-top: 14px;
}

.fs-opt {
  @include press(0.985);
}

.fs-win {
  position: relative;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z4;
  transition: box-shadow 180ms $ease-out;
}

.fs-img {
  width: 100%;
  height: 100%;
  display: block;
}

.fs-opt.on .fs-win {
  box-shadow: inset 0 0 0 1px $mag-hi, inset 0 -3px 0 $mag-hi;
}

.fs-cap {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 1px 0;
}

.fs-name {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  line-height: 1.3;
  color: $z7;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 180ms $ease-out;
}

.fs-opt.on .fs-name {
  color: $z10;
  font-weight: 600;
}

.fs-tick {
  flex: 0 0 auto;
  width: 10px;
  height: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tick {
  width: 4px;
  height: 8px;
  margin-top: -2px;
  border-right: 1.3px solid $mag-hi;
  border-bottom: 1.3px solid $mag-hi;
  transform: rotate(45deg);
}

/* ---------------- 取消 / 确定 ---------------- */
.fs-acts {
  display: flex;
  gap: 10px;
  margin-top: 18px;
}

.fs-btn {
  flex: 1 1 0;
  min-width: 0;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z5;
  @include press(0.985);
}

.fs-btn-t {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z9;
}

/* 唯一的洋红动作：确定 */
.fs-btn-ok {
  background-color: $mag;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);

  .fs-btn-t {
    color: $z10;
  }

  &.busy {
    opacity: 0.6;
  }
}

@include reduce-motion {
  .fs-mask,
  .fs-panel {
    transition-duration: 1ms;
  }
  .fs-panel {
    transform: none;
  }
  .fs-win,
  .fs-name {
    transition: none;
  }
}
</style>
