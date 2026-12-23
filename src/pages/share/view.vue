<template>
  <view class="page">
    <!-- 加载：排线占位（不是灰块） -->
    <view v-if="loading" class="sk">
      <view class="sk-legend"></view>
      <view class="sk-win"></view>
      <view class="sk-line sk-line-a"></view>
      <view class="sk-line sk-line-b"></view>
    </view>

    <!-- 失效态：不存在 / 已撤销 / 已过期，或网络没回来 —— 不区分，只说同一句话 -->
    <view v-else-if="!ok" class="dead">
      <view class="dead-plate">
        <view class="dead-slot"></view>
      </view>
      <text class="dead-title">这个分享已失效</text>
      <text class="dead-sub">链接可能已过期或被撤销</text>
      <view class="dead-btn" v-if="key" @tap="load">
        <text class="dead-btn-t">再试一次</text>
      </view>
    </view>

    <!-- 只读卡片：照片（带风格）+ 日期 + 城市 + 文案 + 落款。没有其它入口 -->
    <view v-else class="card">
      <text class="legend">照片时间胶囊</text>

      <view class="win">
        <pr-image class="win-img" :src="photoSrc" :filter="cardCss" mode="aspectFit" :lazy="false" />
      </view>

      <text class="date" v-if="dateText">{{ dateText }}</text>
      <text class="city" v-if="cityText">{{ cityText }}</text>
      <text class="cap" v-if="captionText">{{ captionText }}</text>

      <view class="rule"></view>
      <text class="sign">PHOTO RECALL</text>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import PrImage from '@/components/pr-image.vue'
import { sharePublicGet, sharePublicThumbUrl } from '@/api'
import { filterCss } from '@/utils/filters'

/**
 * 分享 · 只读页（公开 H5 · 给拿到链接的人看的，不需要装 App、不需要账号）。
 *
 * <p><b>只读的硬约束</b>：这里**不调用** ensureDevice / accounts / 任何带令牌的接口
 * （外部访客不该往 pr_user 里塞新行）；只打公开白名单 `/api/pub/share/{key}` 与它那张图；
 * 页面上没有底栏、没有导航、没有任何跳转入口 —— 看完即止。</p>
 *
 * <p>失效（不存在 / 已撤销 / 已过期 / 网络失败）走同一句「这个分享已失效」：
 * 不区分原因，也就不泄露这条链接是否曾经存在。</p>
 */
const key = ref('')
const loading = ref(true)
const ok = ref(false)
/** PublicShareResp：{ day, city?, caption?, filterId?, filterVersion?, filterStrength?, thumbUrl } */
const data = ref({})

/** 查询参数可能已被平台解码、也可能只解过一次（H5 query 二次编码）—— 解到稳定为止 */
function safeDecode(s) {
  if (!s) return ''
  let cur = String(s)
  for (let i = 0; i < 2; i++) {
    let next
    try {
      next = decodeURIComponent(cur)
    } catch (e) {
      break
    }
    if (next === cur) break
    cur = next
  }
  return cur
}

const photoSrc = computed(() => (key.value ? sharePublicThumbUrl(key.value) : ''))

/** 风格烘焙：与卡片 / 时间线同一条 css（原片 / 缺省 → '' 就是原片） */
const cardCss = computed(() =>
  filterCss(data.value.filterId, data.value.filterVersion, data.value.filterStrength)
)

const dateText = computed(() => {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(data.value.day || ''))
  if (!m) return ''
  return `${Number(m[1])} 年 ${Number(m[2])} 月 ${Number(m[3])} 日`
})

const cityText = computed(() => String(data.value.city || '').trim())
const captionText = computed(() => String(data.value.caption || '').trim())

async function load() {
  if (!key.value) {
    loading.value = false
    ok.value = false
    return
  }
  loading.value = true
  try {
    const res = (await sharePublicGet(key.value)) || {}
    data.value = res
    ok.value = true
  } catch (e) {
    // 「这个分享已失效」/ 网络失败：一律走失效态（文案写死，不用后端 msg 兜底）
    ok.value = false
  } finally {
    loading.value = false
  }
}

onLoad((options) => {
  const o = options || {}
  key.value = safeDecode(o.k).trim()
  load()
})
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  box-sizing: border-box;
  background-color: $field;
  padding: 30px $gutter 48px;
}

/* ---------------- 加载：排线 ---------------- */
.sk {
  padding-top: 4px;
}
.sk-legend {
  width: 88px;
  height: 11px;
  @include hatch-skeleton;
}
.sk-win {
  margin-top: 14px;
  width: 100%;
  aspect-ratio: 960 / 900;
  @include hatch-skeleton;
}
.sk-line {
  height: 14px;
  margin-top: 14px;
  @include hatch-skeleton;
}
.sk-line-a {
  width: 62%;
}
.sk-line-b {
  width: 38%;
}

/* ---------------- 失效态 ---------------- */
.dead {
  padding-top: 44px;
  @include settle(0);
}
.dead-plate {
  width: 104px;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: $z3;
  @include crosshatch($z5, 6px);
  box-shadow: inset 0 0 0 1px $z4;
}
.dead-slot {
  width: 34px;
  height: 52px;
  background-color: $z1;
  box-shadow: inset 0 0 0 1px $z4;
}
.dead-title {
  display: block;
  margin-top: 22px;
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z9;
}
.dead-sub {
  display: block;
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.7;
  color: $text-mid;
}
/* 重试不用洋红：这页没有「主动作」，它只是让访客再取一次 */
.dead-btn {
  display: inline-flex;
  align-items: center;
  margin-top: 22px;
  min-height: 44px;
  padding: 0 24px;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z5;
  @include press(0.97);
}
.dead-btn-t {
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z9;
}

/* ---------------- 只读卡片（版式与分享卡片一致） ---------------- */
.card {
  @include settle(0);
}
.legend {
  display: block;
  @include legend;
  font-size: 11px;
  letter-spacing: 0.16em;
  color: $z7;
}
.win {
  margin-top: 12px;
  width: 100%;
  aspect-ratio: 960 / 900;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z4;
}
.win-img {
  width: 100%;
  height: 100%;
}
.date {
  display: block;
  margin-top: 20px;
  font-size: 24px;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z10;
}
.city {
  display: block;
  margin-top: 10px;
  font-size: 14px;
  color: $z7;
}
.cap {
  display: block;
  margin-top: 10px;
  font-size: 15px;
  line-height: 1.6;
  color: $z9;
  overflow-wrap: break-word;
}
.rule {
  height: 1px;
  margin-top: 28px;
  background-color: $z4;
}
.sign {
  display: block;
  margin-top: 12px;
  @include legend;
  font-size: 11px;
  letter-spacing: 0.16em;
  color: $z7;
}

@include reduce-motion {
  .dead,
  .card {
    animation: none;
  }
}
</style>
