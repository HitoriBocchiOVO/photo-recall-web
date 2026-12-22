<template>
  <view class="fs-wrap">
    <!-- 抽屉（z-index: 120）：遮罩调淡，让上方查看器大图露出来，实时套草稿 -->
    <view v-if="rendered" class="fs" :class="{ on: active }" @touchmove.stop.prevent>
      <view class="fs-mask" />

      <!-- 上方整块 = 试印页入口：点大图任意位置都是「放大试印」，不会误关抽屉。
           取消只留底栏按钮与试印层的取消；.fs-mask 已被 .fs-top 完全盖住，故不挂 @tap。 -->
      <view class="fs-top" @tap="openFull">
        <view class="fs-zoom">
          <text class="fs-zoom-t">点图放大试印</text>
        </view>
      </view>

      <view class="fs-panel">
        <text class="fs-title">冲印风格</text>

        <!-- 4 格：固定按 100% 展示各预设本色（纯 CSS 预览，不用 canvas） -->
        <view class="fs-grid">
          <view
            class="fs-opt"
            :class="{ on: isPicked(o), 'on-old': isPickedSameId(o) }"
            v-for="o in options"
            :key="o.id || 'origin'"
            @tap="pickAndZoom(o)"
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
              <view class="fs-tick" v-if="isPicked(o) || isPickedSameId(o)">
                <view class="tick"></view>
              </view>
            </view>
          </view>
        </view>

        <!-- 程度（0..100）：选了预设才有；原片没有强度可言 -->
        <view class="fs-deg" v-if="showDeg">
          <view class="fs-deg-head">
            <text class="fs-deg-k">程度</text>
            <text class="fs-deg-v">{{ strength }}%</text>
          </view>
          <view class="fs-deg-bar">
            <slider
              :value="strength"
              :min="0"
              :max="100"
              :step="1"
              :disabled="saving"
              block-size="16"
              @changing="onDegChanging"
              @change="onDegChange"
            />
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

    <!-- 全屏试印层（z-index: 140，在抽屉 / 弹窗之上）：整屏图套着当前草稿，草稿与抽屉共用同一份 -->
    <view v-if="fullOn" class="fp" @touchmove.stop.prevent>
      <view class="fp-stage">
        <image class="fp-img" :src="src" mode="aspectFit" :style="draftCss ? { filter: draftCss } : null" />
      </view>

      <view class="fp-close" @tap.stop="closeFull">
        <view class="x x-a"></view>
        <view class="x x-b"></view>
      </view>

      <view class="fp-foot" @tap.stop>
        <view class="fp-head">
          <text class="fp-name">{{ pickedName }}</text>
          <text class="fp-deg-v" v-if="showDeg">程度 {{ strength }}%</text>
        </view>

        <!-- 4 个预设小切换：试印页里可以现场换 -->
        <view class="fp-presets">
          <view
            class="fp-p"
            :class="{ on: isPicked(o), 'on-old': isPickedSameId(o) }"
            v-for="o in options"
            :key="'fp-' + (o.id || 'origin')"
            @tap="pick(o)"
          >
            <view class="fp-p-win">
              <image
                class="fp-p-img"
                :src="src"
                mode="aspectFill"
                :style="o.css ? { filter: o.css } : null"
              />
            </view>
            <text class="fp-p-t">{{ o.name }}</text>
          </view>
        </view>

        <!-- 同一条程度滑块：抽屉与试印页看的是同一份 strength -->
        <view class="fs-deg" v-if="showDeg">
          <view class="fs-deg-head">
            <text class="fs-deg-k">程度</text>
            <text class="fs-deg-v">{{ strength }}%</text>
          </view>
          <view class="fs-deg-bar">
            <slider
              :value="strength"
              :min="0"
              :max="100"
              :step="1"
              :disabled="saving"
              block-size="16"
              @changing="onDegChanging"
              @change="onDegChange"
            />
          </view>
        </view>

        <view class="fp-acts">
          <view class="fs-btn" @tap="closeFull">
            <text class="fs-btn-t">取消</text>
          </view>
          <view class="fs-btn fs-btn-ok" :class="{ busy: saving }" @tap="onConfirm">
            <text class="fs-btn-t">确定</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch, onUnmounted } from 'vue'
import { api } from '@/api'
import { filterOptions, filterCss, filterName, normalizeStrength } from '@/utils/filters'

/**
 * 冲印风格抽屉（P0 · 单张改 / 取消）+ 程度滑块 + 全屏试印层。
 *
 * <p>非破坏性：这里只改库里那条「配方」（PUT /api/photo/{id}/filter），
 * 缩略图字节一个都不动；所以预览直接用同一张缩略图套各自 css，纯 CSS，不用 canvas。</p>
 *
 * <p>一份草稿，两处入口：抽屉与全屏试印层共用 <b>pickedId / pickedVersion / strength</b>，
 * 换层不丢东西。草稿一变就 emit('preview', css)，页面把它接到 <pr-viewer :filter> 上 ——
 * 抽屉遮罩调淡之后，上方大图就跟着草稿实时变（SPEC §0.5）。</p>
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
  /** 该照片的缩略图 URL：4 格预览 + 试印页整屏都用同一张 */
  src: { type: String, default: '' },
  filterId: { type: String, default: '' },
  filterVersion: { type: Number, default: null },
  /** 这张图当前的强度 0..100（缺省 100）；原片时无意义 */
  filterStrength: { type: Number, default: 100 }
})
const emit = defineEmits(['close', 'saved', 'preview'])

const options = filterOptions()

const rendered = ref(false)
const active = ref(false)
const saving = ref(false)
/** 全屏试印层是否开着（草稿与抽屉共用，关闭抽屉时一起收掉） */
const fullOn = ref(false)
/** 抽屉内的草稿选中（接口成功前不动父层状态） */
const pickedId = ref('')
const pickedVersion = ref(null)
/** 草稿强度：0..100；原片时无意义（滑块隐藏） */
const strength = ref(100)
let timer = null

/** 选了预设才有「程度」可言：原片那格不给滑块 */
const showDeg = computed(() => !!pickedId.value)

/** 草稿 css：试印页整屏图与回传给页面的预览都用这一条 */
const draftCss = computed(() => filterCss(pickedId.value, pickedVersion.value, strength.value))

/** 试印页底部那个当前预设名（未知 / 空 → 「原片」） */
const pickedName = computed(() => filterName(pickedId.value))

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

/**
 * 存量旧版（半选态）：同 id、但库里的 version 与选项表（只展示最高版）对不上 ——
 * 例如存量记录还是 vintage/1，而选项里只有 vintage/2。
 *
 * <p>只用于「当前是哪一档」的弱高亮（class `on-old`），<b>不算选中</b>：
 * pickedVersion 保持库里原值，确定时照旧写回原版本；用户主动点选那格才升级。</p>
 */
function isPickedSameId(o) {
  const oid = (o && o.id) || ''
  const pid = pickedId.value || ''
  if (!oid || oid !== pid) return false
  // 版本缺失（脏数据）= 没有可用的配方，不做半选
  if (normVersion(pickedVersion.value) === null) return false
  // 版本对得上由 on 态负责，两态不叠加
  return !isPicked(o)
}

/** 草稿变了就回传给页面（查看器大图实时用）：原片 / 强度 0 → '' */
function emitPreview() {
  emit('preview', draftCss.value)
}

watch(
  () => props.show,
  (v) => {
    clearTimeout(timer)
    if (v) {
      pickedId.value = props.filterId || ''
      pickedVersion.value = props.filterId ? normVersion(props.filterVersion) : null
      strength.value = normalizeStrength(props.filterStrength)
      saving.value = false
      fullOn.value = false
      rendered.value = true
      active.value = false
      timer = setTimeout(() => {
        active.value = true
      }, 30)
      // 打开就把当前草稿告诉页面：上方大图从一开始就是「草稿的样子」
      emitPreview()
    } else if (rendered.value) {
      active.value = false
      fullOn.value = false
      timer = setTimeout(() => {
        rendered.value = false
      }, 260)
    }
  }
)

/** 切预设（抽屉的格子与试印页的小切换共用）：原片时把版本清掉 */
function pick(o) {
  if (saving.value) return
  pickedId.value = (o && o.id) || ''
  pickedVersion.value = o && o.id ? normVersion(o.version) : null
  emitPreview()
}

/** 抽屉里点缩略图 = 选这个预设 + 直接进全屏试印（SPEC §0.5） */
function pickAndZoom(o) {
  if (saving.value) return
  pick(o)
  fullOn.value = true
}

/** 点主图 / 「点图放大试印」：进全屏试印层（draft 不动） */
function openFull() {
  if (saving.value) return
  fullOn.value = true
}

/** 试印页右上角 × 与「取消」：回抽屉，草稿保留（不提交） */
function closeFull() {
  if (saving.value) return
  fullOn.value = false
}

/** 拖滑块：@changing 实时、@change 收尾 —— 两处都只做一件事：更新草稿 + 回传预览 */
function onDegChanging(e) {
  setStrength(e && e.detail ? e.detail.value : strength.value)
}
function onDegChange(e) {
  setStrength(e && e.detail ? e.detail.value : strength.value)
}
function setStrength(v) {
  if (saving.value) return
  strength.value = normalizeStrength(v)
  emitPreview()
}

// 组件卸载时收掉未触发的过渡定时器（照 pr-viewer 的做法），别在拆掉后再写 ref
onUnmounted(() => {
  clearTimeout(timer)
})

function onCancel() {
  if (saving.value) return
  emit('close')
}

/**
 * 确定（抽屉与试印页共用同一条）：落库带 strength → saved → 关闭。
 * 失败不关闭、不改草稿（existing 口径）。
 */
async function onConfirm() {
  if (saving.value) return
  if (!props.photoId) {
    uni.showToast({ title: '这张照片还没就位', icon: 'none' })
    return
  }
  const filterId = pickedId.value || ''
  const filterVersion = filterId ? pickedVersion.value : null
  // 原片：强度一并清掉（后端把三列写 NULL）
  const filterStrength = filterId ? strength.value : null
  saving.value = true
  try {
    await api.setPhotoFilter(props.photoId, filterId, filterVersion, filterStrength)
    uni.showToast({ title: '已换风格', icon: 'none' })
    fullOn.value = false
    emit('saved', { filterId, filterVersion, filterStrength })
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
/* 抽屉在大图查看器（z-index: 100）之上；试印层再压在抽屉 / 弹窗之上（140）。
   .fs-wrap 只是个占位的壳（两个子层都是 fixed，它自己零高、不设 z-index，
   免得自建层叠上下文把 120 / 140 关在里面）。 */
.fs {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 120;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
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

/* 调淡：抽屉开着时上方查看器那张大图要看得见，并且跟着草稿实时变 */
.fs.on .fs-mask {
  opacity: 0.35;
}

/* ---------------- 上方：大图区（整块 = 进全屏试印；这里不再有「取消」热区） ---------------- */
.fs-top {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
}

.fs-zoom {
  flex: 0 0 76%;
  margin: 0 6%;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding-bottom: 10px;
  @include press(0.992);
}

.fs-zoom-t {
  @include legend;
  font-size: 10.5px;
  letter-spacing: 0.12em;
  color: $z7;
  padding: 6px 12px;
  background-color: $z0;
  box-shadow: inset 0 0 0 1px $z4;
}

/* 底部抽屉：暗场里的一张暗纸（Z2 墨），顶边一道 Z4 细线，只在「离开页面」处给投影 */
.fs-panel {
  position: relative;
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

/* 存量旧版（同 id 但版本对不上，选项表只有最高版）：弱高亮「当前是哪一档」，
   不算选中 —— 边框/勾用同一支 $mag-hi 降透明度，不引入新色值 */
.fs-opt.on-old .fs-win {
  box-shadow: inset 0 0 0 1px rgba($mag-hi, 0.45);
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

.fs-opt.on-old .fs-name {
  color: $z9;
}

.fs-opt.on-old .tick {
  opacity: 0.5;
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

/* ---------------- 程度（0..100）：抽屉与试印页共用同一套样式 ---------------- */
.fs-deg {
  margin-top: 14px;
}

.fs-deg-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}

.fs-deg-k {
  @include legend;
  color: $z7;
}

.fs-deg-v {
  @include quantity;
  font-size: 12px;
  line-height: 1;
  color: $z10;
}

/* uni <slider> 的默认色是蓝的 —— 这里全部换成本世界的 zone ramp / 洋红（不新增颜色） */
.fs-deg-bar {
  margin-top: 2px;

  :deep(uni-slider) {
    display: block;
    margin: 0;
  }

  :deep(.uni-slider-wrapper) {
    min-height: 16px;
  }

  :deep(.uni-slider-tap-area) {
    padding: 10px 0;
  }

  :deep(.uni-slider-handle-wrapper) {
    height: 2px;
    border-radius: 0;
    background-color: $z5;
  }

  :deep(.uni-slider-track) {
    border-radius: 0;
    background-color: $mag-hi;
  }

  :deep(.uni-slider-thumb) {
    background-color: $z10;
    box-shadow: 0 0 0 1px $z0;
  }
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

/* ---------------- 全屏试印层（z-index: 140） ---------------- */
.fp {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 140;
  background-color: $z0;
  animation: fp-in 220ms $ease-out both;
}

@keyframes fp-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.fp-stage {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
}

.fp-img {
  width: 100%;
  height: 100%;
  display: block;
}

/* 右上角 ×：一张方纸片 + 两笔画的 ×（照 pr-viewer 的做法，不用字体字符当图标） */
.fp-close {
  position: absolute;
  top: 48px;
  right: 14px;
  z-index: 3;
  width: 40px;
  height: 40px;
  background-color: $z9;
  @include press(0.94);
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

.fp-foot {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2;
  padding: 14px $gutter 22px;
  background-color: $z2;
  border-top: 1px solid $z4;
  box-shadow: 0 -14px 34px rgba(0, 0, 0, 0.55);
}

.fp-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.fp-name {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 17px;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z10;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fp-presets {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-top: 12px;
}

.fp-p {
  min-width: 0;
  @include press(0.98);
}

.fp-p-win {
  aspect-ratio: 1 / 1;
  overflow: hidden;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z4;
  transition: box-shadow 180ms $ease-out;
}

.fp-p-img {
  width: 100%;
  height: 100%;
  display: block;
}

.fp-p.on .fp-p-win {
  box-shadow: inset 0 0 0 1px $mag-hi, inset 0 -3px 0 $mag-hi;
}

.fp-p.on-old .fp-p-win {
  box-shadow: inset 0 0 0 1px rgba($mag-hi, 0.45);
}

.fp-p-t {
  display: block;
  padding-top: 6px;
  font-size: 11px;
  line-height: 1.3;
  color: $z7;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 180ms $ease-out;
}

.fp-p.on .fp-p-t {
  color: $z10;
  font-weight: 600;
}

.fp-p.on-old .fp-p-t {
  color: $z9;
}

.fp-acts {
  display: flex;
  gap: 10px;
  margin-top: 14px;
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
  .fs-name,
  .fp-p-win,
  .fp-p-t {
    transition: none;
  }
  .fp {
    animation: none;
  }
}
</style>
