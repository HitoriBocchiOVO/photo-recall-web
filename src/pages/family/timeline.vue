<template>
  <view class="page">
    <view class="head">
      <view class="head-main">
        <view class="head-rule"></view>
        <view class="head-top">
          <text class="legend">共享相册</text>
          <text class="legend">{{ creatorName ? '创建者：' + creatorName : '' }}</text>
        </view>
        <text class="title">{{ albumName }}</text>
      </view>
      <view class="close" @tap="back">
        <view class="x x-a"></view>
        <view class="x x-b"></view>
      </view>
    </view>

    <!-- 操作条：管理开关 + 添加照片（空相册不显示：主动作交给空态那个按钮） -->
    <view v-if="loaded && !errorMsg && !noId && groups.length" class="bar">
      <view class="bar-btn" :class="{ on: manageOn }" @tap="toggleManage">
        <text class="bar-t">{{ manageOn ? '管理好了' : '管理' }}</text>
      </view>
      <view class="bar-btn" @tap="goPick">
        <text class="bar-t">+ 添加照片</text>
      </view>
    </view>

    <view v-if="loading && !items.length && !noId" class="sk-grid">
      <view class="sk sk-cell" v-for="n in 9" :key="'sk' + n"></view>
    </view>
    <view v-else-if="errorMsg" class="err-wrap">
      <pr-error :msg="errorMsg" @retry="reload" />
    </view>
    <view v-else-if="noId" class="empty">
      <view class="blank-print">
        <view class="plus plus-h"></view>
        <view class="plus plus-v"></view>
      </view>
      <view class="empty-body">
        <text class="empty-title">没有指定相册</text>
        <view class="empty-btn" @tap="back">返回家庭</view>
      </view>
    </view>

    <scroll-view
      v-else
      class="tl"
      scroll-y
      :show-scrollbar="false"
      @scrolltolower="onReachBottom"
    >
      <!-- 空态：这个相册还没人放照片 -->
      <view v-if="!groups.length" class="empty">
        <view class="blank-print">
          <view class="plus plus-h"></view>
          <view class="plus plus-v"></view>
        </view>
        <view class="empty-body">
          <text class="empty-title">这个相册还是空的</text>
          <text class="empty-sub">挑几张你自己的照片放进来，家里人就都能看到了</text>
          <view class="empty-btn" @tap="goPick">添加照片</view>
        </view>
      </view>

      <template v-else>
        <view
          v-for="(g, gi) in groups"
          :key="g.year"
          class="group settle-anim"
          :style="{ animationDelay: gi * 60 + 'ms' }"
        >
          <!-- 年份 = 章节：大号年份 + 张数卷标 -->
          <view class="chapter">
            <text class="ch-year" :class="{ unknown: g.year === '未知' }">{{ g.year }}</text>
            <text class="ch-meta">{{ g.items.length }} 张</text>
          </view>
          <view class="ch-rule"></view>

          <!-- 稀疏年份（1–2 张）：印样铺满整行，不留空列 -->
          <view class="plates" v-if="g.items.length < 3" :class="g.items.length === 1 ? 'one' : 'two'">
            <view
              class="plate"
              :class="{ fresh: freshIdx.has(item.id), managing: manageOn }"
              :style="freshIdx.has(item.id) ? { animationDelay: freshIdx.get(item.id) * 40 + 'ms' } : null"
              v-for="item in g.items"
              :key="item.id"
              @tap="open(item)"
            >
              <view class="plate-win" :id="'pv-' + item.id">
                <pr-image class="plate-img" :src="item.url" :filter="item.filterCss" mode="aspectFill" />
                <view class="rm" v-if="canRemove(item)" @tap.stop="askRemove(item)">
                  <text class="rm-t">移除</text>
                </view>
              </view>
              <view class="plate-cap">
                <text class="plate-date">{{ humanDay(item.day) }}</text>
                <!-- 共享相册里每张都标作者：这是谁的照片 -->
                <text class="plate-who">{{ item.ownerName || '未知' }}</text>
              </view>
            </view>
          </view>

          <!-- 密排年份：3 列接触印相 -->
          <view class="grid" v-else>
            <view
              class="cell"
              :class="[cellSpan(g.items.length, i), { fresh: freshIdx.has(item.id) }]"
              :style="freshIdx.has(item.id) ? { animationDelay: freshIdx.get(item.id) * 40 + 'ms' } : null"
              v-for="(item, i) in g.items"
              :key="item.id"
              :id="'pv-' + item.id"
              @tap="open(item)"
            >
              <pr-image class="cell-img" :src="item.url" :filter="item.filterCss" mode="aspectFill" />
              <view class="who" v-if="item.ownerName">
                <text class="who-t">{{ item.ownerName }}</text>
              </view>
              <view class="rm" v-if="canRemove(item)" @tap.stop="askRemove(item)">
                <text class="rm-t">移除</text>
              </view>
            </view>
          </view>
        </view>
      </template>

      <view class="end" v-if="groups.length || hasMore || moreError">
        <view class="end-rule"></view>
        <!-- 分页失败：原地给一行可点的重试，已加载的照片留在屏上 -->
        <text v-if="moreError" class="end-t end-retry" @tap="loadMore">加载失败，点击重试</text>
        <text v-else class="end-t">{{ hasMore ? '上滑加载更多' : '这已经是最后一张了' }}</text>
      </view>

      <!-- 删除相册：只有相册创建者或家庭创建者看得到（只删相册，不删照片） -->
      <view class="danger" v-if="canDelete">
        <text class="danger-link" @tap="askDeleteAlbum">删除相册</text>
        <text class="danger-note">只删相册，里面的照片还在各自主人的相册里</text>
      </view>
    </scroll-view>

    <pr-viewer :show="viewerOn" :src="viewerUrl" :filter="viewerCss" :from="viewerFrom" @close="viewerOn = false">
      <template #foot>
        <view class="viewer-foot">
          <view class="vf-rec">
            <view class="vf-cell">
              <text class="vf-year">{{ viewerYear }}</text>
            </view>
            <view class="vf-cell vf-cell-meta">
              <text class="vf-meta">{{ viewerMeta }}</text>
            </view>
          </view>
        </view>
      </template>
    </pr-viewer>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import PrImage from '@/components/pr-image.vue'
import PrViewer from '@/components/pr-viewer.vue'
import PrError from '@/components/pr-error.vue'
import { api, thumbUrl, ensureDevice } from '@/api'
import { rectOf } from '@/utils/flip'
import { filterCss, normalizeStrength } from '@/utils/filters'

/**
 * 共享相册 · 相册详情（二级页 · 无 tab-bar）。
 *
 * <p>数据：`/api/album/{id}/timeline?cursor=&size=30`，游标分页，结构与时间线同构，
 * 每条多带 ownerId / ownerName（作者）。分组沿用时间线那套口径：按年分章节，
 * 1–2 张的稀疏年给大张印样，≥3 张给 3 列接触印相。</p>
 *
 * <p>权限（SPEC §0.1-12/13）：开「管理」后每张右上出现「移除」，但只有
 * ① 这张是我的（item.ownerId === 我的 userId，userId 从 api.me() 拿）、
 * ② 我是相册创建者（onLoad 的 creator）、③ 我是家庭 OWNER（由 loadIdentity() 里
 * api.familyMe() 的 role === 'OWNER' 算，**不信** query 的 owner 标记；拿不到就保守当 false）
 * 三种情况才显示。「删除相册」同样只给 ②③。</p>
 *
 * <p>错误口径：首屏失败走整页 pr-error + 重试；分页失败只在底部给一行可点的重试
 * （不顶替已加载的照片，也不自动反复重试）。</p>
 *
 * <p>布局硬约束（时间线实测踩到过）：根 `.page` 必须 `height:100vh; overflow:hidden`，
 * 内部 scroll-view 必须 `flex:1; min-height:0` —— 否则 @scrolltolower 永不触发、分页加载不出来。</p>
 */
const albumId = ref(0)
const albumName = ref('共享相册')
/** 相册创建者 user id（家庭页跳转时带在 query 里） */
const creatorId = ref(0)
/** 我是不是家庭 OWNER：由 api.familyMe() 的 role 算（不信 query 的 owner），请求失败保守当 false */
const ownerFlag = ref(false)
/** 没有 id（直接打开 / 参数被截断）：不重试，给空态 + 回家庭页 */
const noId = ref(false)

const loading = ref(true)
const loaded = ref(false)
const errorMsg = ref('')
const items = ref([])
const cursor = ref('')
const hasMore = ref(false)
/** 分页（loadMore）失败：只在底部出一行「点击重试」，不顶替已加载的照片 */
const moreError = ref(false)
/** 新到的一批照片 id → 批内序号：逐张 stagger 入场 */
const freshIdx = ref(new Map())
let freshTimer = null

/** 我的 userId（api.me() 拿；失败静默 → 只影响「移除」按钮显不显示） */
const myId = ref(0)
/** 相册创建者的展示名（家庭页不给名字，进页后从 /api/family/me 的成员表里解出来） */
const creatorName = ref('')
/** 管理开关（默认关） */
const manageOn = ref(false)

const isCreator = computed(
  () => myId.value > 0 && creatorId.value > 0 && Number(myId.value) === Number(creatorId.value)
)
const isOwner = computed(() => ownerFlag.value)
const canDelete = computed(() => loaded.value && !errorMsg.value && (isCreator.value || isOwner.value))

function toast(msg) {
  uni.showToast({ title: msg, icon: 'none' })
}

/**
 * 查询参数可能已被平台解码、也可能被解过一次而已（H5 上 query 走二次编码）——
 * 反复解到稳定为止（普通中文解不动就原样返回），别把相册名少解一层。
 */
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

function markFresh(list) {
  const m = new Map()
  list.forEach((it, i) => m.set(it.id, i))
  freshIdx.value = m
  clearTimeout(freshTimer)
  // 动画放完就清掉，避免之后无关的重渲染又触发一次入场
  freshTimer = setTimeout(() => {
    freshIdx.value = new Map()
  }, 1800)
}

function humanDay(day) {
  if (!day) return ''
  const [, m, d] = day.split('-')
  return `${Number(m)}月${Number(d)}日`
}

const groups = computed(() => {
  const map = new Map()
  for (const it of items.value) {
    const y = it.day ? String(it.day).slice(0, 4) : '未知'
    if (!map.has(y)) map.set(y, [])
    map.get(y).push(it)
  }
  return Array.from(map.entries()).map(([year, list]) => ({ year, items: list }))
})

/** 密排年份的错位：规则固定（不随机，避免重排抖动） */
function cellSpan(len, i) {
  if (i === 0 && len >= 5) return 'tall'
  if (i === 3 && len >= 6) return 'wide'
  return ''
}

function mapItems(list) {
  return (list || []).map((it) => ({
    id: it.id,
    day: it.day,
    city: it.city,
    ownerId: it.ownerId,
    ownerName: it.ownerName || '',
    url: thumbUrl(it.id),
    filterId: it.filterId || '',
    filterVersion: it.filterVersion || null,
    filterStrength: normalizeStrength(it.filterStrength),
    filterCss: filterCss(it.filterId, it.filterVersion, it.filterStrength)
  }))
}

/* ---------------- 我的身份 / 作者名 ---------------- */

/** 取我的 userId（决定「移除」看不看得到）与相册创建者的展示名；两者失败都静默，不挡照片。 */
async function loadIdentity() {
  try {
    const u = await api.me()
    if (u && u.id) myId.value = u.id
  } catch (e) {
    /* 静默：拿不到 me 只是少一种移除权限，后端仍会校验 */
  }
  try {
    const f = await api.familyMe()
    // 「我是不是家庭 OWNER」只认服务端给的 role —— query 里的 owner 可被手改/截断，不采信
    ownerFlag.value = !!(f && f.role === 'OWNER')
    const members = (f && f.members) || []
    for (const m of members) {
      if (!m || !m.userId) continue
      if (m.isMe && !myId.value) myId.value = m.userId
      if (creatorId.value && Number(m.userId) === Number(creatorId.value)) {
        creatorName.value = m.name || ''
      }
    }
  } catch (e) {
    // 静默：家庭信息拿不到 → 保守当「不是 OWNER」，只是少两种权限按钮（后端仍全量校验）
    ownerFlag.value = false
  }
}

/* ---------------- 移除照片的权限 ---------------- */

function canRemove(item) {
  if (!manageOn.value || !item) return false
  if (isOwner.value) return true
  if (isCreator.value) return true
  return myId.value > 0 && Number(item.ownerId) === Number(myId.value)
}

/* ---------------- 加载 ---------------- */

async function reload() {
  loading.value = true
  errorMsg.value = ''
  moreError.value = false
  cursor.value = ''
  hasMore.value = false
  if (!albumId.value) {
    // 没有 id：重试多少次都一样 → 空态 + 回家庭页，不给会永远失败的重试
    loading.value = false
    noId.value = true
    items.value = []
    return
  }
  noId.value = false
  try {
    await ensureDevice()
    const page = (await api.albumTimeline(albumId.value, '', 30)) || {}
    items.value = mapItems(page.items)
    markFresh(items.value)
    cursor.value = page.nextCursor || ''
    hasMore.value = !!page.hasMore
    loaded.value = true
  } catch (e) {
    errorMsg.value = (e && e.message) || '加载失败'
    items.value = []
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  if (!hasMore.value || !cursor.value || loading.value) return
  loading.value = true
  moreError.value = false
  try {
    const page = (await api.albumTimeline(albumId.value, cursor.value, 30)) || {}
    const more = mapItems(page.items)
    items.value = items.value.concat(more)
    markFresh(more)   // 只让新一批淡入，前面已经看过的保持不动
    cursor.value = page.nextCursor || ''
    hasMore.value = !!page.hasMore
  } catch (e) {
    // 分页失败不写 errorMsg —— 已加载的照片不能被整页错误顶掉。
    // 屏上有内容：底部给一行「加载失败，点击重试」；屏上本来就空才落整页错误态。
    if (!items.value.length) {
      errorMsg.value = (e && e.message) || '加载失败'
    } else {
      moreError.value = true
    }
  } finally {
    loading.value = false
  }
}

/** 触底自动加载：分页失败后不再自动重试（否则滚到底会反复抖动），改由用户点底部那一行重试 */
function onReachBottom() {
  if (moreError.value) return
  loadMore()
}
onLoad((options) => {
  const o = options || {}
  const id = Number(safeDecode(o.id))
  albumId.value = Number.isFinite(id) && id > 0 ? Math.floor(id) : 0
  albumName.value = safeDecode(o.name) || '共享相册'
  const c = Number(safeDecode(o.creator))
  creatorId.value = Number.isFinite(c) && c > 0 ? Math.floor(c) : 0
  // 「我是不是家庭 OWNER」不看 query 的 owner（进页后由 loadIdentity() 的 familyMe 响应算）
  // 上一次「挑照片」留下的刷新标记在这里一次性消费掉：本页 onLoad 本来就是要重拉第一页，
  // 标记留着会让下次进同一相册的 onShow 多触发一次多余 reload（pick 走 redirectTo 时不回旧实例）
  uni.removeStorageSync('pr_album_added')
  loadIdentity()
  reload()
})

/**
 * 从「挑照片」页回来要刷新：pick 完成时写了 pr_album_added=相册 id，
 * 本页 onShow 读到它就重拉第一页并清掉标记 —— 不做「每次 onShow 都重拉」，否则滚位会丢。
 */
let shownOnce = false
onShow(() => {
  if (!shownOnce) {
    // 首次进入由 onLoad 负责，别重复拉一遍
    shownOnce = true
    return
  }
  const added = uni.getStorageSync('pr_album_added')
  if (added !== '' && added !== null && added !== undefined && String(added) === String(albumId.value)) {
    uni.removeStorageSync('pr_album_added')
    reload()
  }
})

/* ---------------- 管理 / 移除 / 删除相册 ---------------- */

function toggleManage() {
  manageOn.value = !manageOn.value
}

function askRemove(item) {
  uni.showModal({
    title: '从相册移除这张？',
    content: '只是从共享相册里拿出来，照片本身不删，还在它主人的相册里。',
    confirmText: '移除',
    confirmColor: '#FF7A45',
    cancelText: '取消',
    success: async (r) => {
      if (!r.confirm) return
      try {
        await api.albumRemovePhoto(albumId.value, item.id)
        items.value = items.value.filter((it) => it.id !== item.id)
        if (viewerOn.value && viewerId.value === item.id) viewerOn.value = false
        toast('已移出相册')
        // 这一页被移空了但后面还有 —— 直接接上下一页，别让人误以为相册空了
        if (!items.value.length && hasMore.value) await loadMore()
      } catch (e) {
        toast((e && e.message) || '移除失败')
      }
    }
  })
}

function askDeleteAlbum() {
  uni.showModal({
    title: '删除这个相册？',
    content: '只删相册，不删照片：里面的照片还在各自主人的相册里。删掉不能恢复。',
    confirmText: '删除',
    confirmColor: '#FF7A45',
    cancelText: '取消',
    success: async (r) => {
      if (!r.confirm) return
      try {
        await api.albumDelete(albumId.value)
        toast('相册已删除')
        // 栈里还有上一个家庭页 → 原路返回（它的 onShow 会自己刷新），别再多堆一层同名页；
        // 直接打开 / 刷新时栈=1，只能 redirectTo 兜底到家庭页
        let stackLen = 0
        try {
          stackLen = (typeof getCurrentPages === 'function' && getCurrentPages() && getCurrentPages().length) || 0
        } catch (e) {
          stackLen = 0
        }
        if (stackLen > 1) {
          uni.navigateBack({ fail: () => uni.redirectTo({ url: '/pages/family/index' }) })
        } else {
          uni.redirectTo({ url: '/pages/family/index' })
        }
      } catch (e) {
        toast((e && e.message) || '删除失败')
      }
    }
  })
}

/* ---------------- 大图 ---------------- */
const viewerOn = ref(false)
const viewerUrl = ref('')
const viewerCss = ref('')
const viewerYear = ref('')
const viewerMeta = ref('')
const viewerId = ref(0)
const viewerFrom = ref(null)

async function open(item) {
  viewerId.value = item.id
  viewerUrl.value = item.url
  viewerCss.value = item.filterCss || ''
  viewerYear.value = `${item.day ? String(item.day).slice(0, 4) + '年' : ''}${humanDay(item.day)}`
  viewerMeta.value = item.ownerName ? `${item.ownerName} 拍的` : '未知作者'
  viewerFrom.value = await rectOf('#pv-' + item.id)
  viewerOn.value = true
}

/* ---------------- 导航 ---------------- */

function goPick() {
  if (!albumId.value) return
  uni.navigateTo({
    url:
      '/pages/family/pick?id=' +
      albumId.value +
      '&name=' +
      encodeURIComponent(albumName.value || '') +
      '&creator=' +
      creatorId.value +
      '&owner=' +
      (ownerFlag.value ? 1 : 0)
  })
}

function back() {
  // 优先原路返回（从家庭页进来的就回家庭页）；直接打开 / 刷新时页面栈只有 1 层，
  // H5 上 navigateBack 会静默无效（连 fail 都不触发）→ 显式 redirectTo 兜底到家庭页
  let stackLen = 0
  try {
    stackLen = (typeof getCurrentPages === 'function' && getCurrentPages() && getCurrentPages().length) || 0
  } catch (e) {
    stackLen = 0
  }
  if (stackLen > 1) {
    uni.navigateBack({ fail: () => uni.redirectTo({ url: '/pages/family/index' }) })
  } else {
    uni.redirectTo({ url: '/pages/family/index' })
  }
}
</script>

<style scoped lang="scss">
.page {
  /* 必须定死高度让 scroll-view 自己滚：min-height 会让内容把容器撑高、scrolltolower 永不触发 */
  height: 100vh;
  overflow: hidden;
  background-color: $field;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
}

/* ---------------- 抬头 ---------------- */
.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 30px $gutter 14px;
}
.head-main {
  flex: 1 1 auto;
  min-width: 0;
}
.head-rule {
  height: 1px;
  background-color: $z4;
}
.head-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 8px;
}
.legend {
  @include legend;
  color: $z7;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.title {
  display: block;
  margin-top: 14px;
  font-size: 24px;
  line-height: 1.2;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: $z10;
  overflow-wrap: break-word;
}
/* 返回：方纸片 + 两笔画的 ×（与导入页同一个做法；44px 保证点按区） */
.close {
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  margin-top: 10px;
  position: relative;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z5;
  @include press(0.94);
}
.x {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 14px;
  height: 1.3px;
  background-color: $z9;
}
.x-a {
  transform: translate(-50%, -50%) rotate(45deg);
}
.x-b {
  transform: translate(-50%, -50%) rotate(-45deg);
}

/* ---------------- 操作条 ---------------- */
.bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 $gutter 12px;
}
/* 中性暗面按钮；打开管理时描边与字变洋红（洋红 = 选中/正在做的那个动作） */
.bar-btn {
  min-height: 40px;
  padding: 0 16px;
  display: flex;
  align-items: center;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z5;
  @include press(0.96);

  &.on {
    background-color: $z1;
    box-shadow: inset 0 0 0 1px $mag;

    .bar-t {
      color: $mag-hi;
    }
  }
}
.bar-t {
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z9;
}

/* ---------------- 骨架：排线 ---------------- */
.sk-grid {
  flex: 1;
  padding: 4px $gutter;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2px;
  align-content: start;
}
.sk {
  @include hatch-skeleton;
}
.sk-cell {
  aspect-ratio: 1 / 1;
}

.err-wrap {
  padding: 0 $gutter;
}

/* ---------------- 空态：空白印相 ---------------- */
.empty {
  padding: 34px $gutter 0;
}
.blank-print {
  position: relative;
  height: 176px;
  background-color: $z3;
  border: 1px dashed $z5;
  display: flex;
  align-items: center;
  justify-content: center;
}
.plus {
  position: absolute;
  background-color: $z6;
}
.plus-h {
  width: 26px;
  height: 1px;
}
.plus-v {
  width: 1px;
  height: 26px;
}
.empty-body {
  padding-top: 16px;
}
.empty-title {
  display: block;
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z10;
}
.empty-sub {
  display: block;
  margin-top: 6px;
  font-size: 13px;
  line-height: 1.6;
  color: $text-mid;
}
.empty-btn {
  display: inline-block;
  margin-top: 18px;
  padding: 13px 28px;
  line-height: 1.3;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z10;
  background-color: $mag;
  @include press(0.97);
}

/* ---------------- 按年翻：章节 ---------------- */
.tl {
  flex: 1;
  min-height: 0;   /* 纵向 flex 子项默认 min-height:auto 会被内容撑开，必须显式归零才能内部滚动 */
  padding: 0 $gutter;
  box-sizing: border-box;
}
.chapter {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding-top: 26px;
}
.ch-year {
  @include quantity;
  font-size: 40px;
  line-height: 1;
  font-weight: 600;
  letter-spacing: -0.03em;
  color: $z10;

  &.unknown {
    font-size: 26px;
  }
}
.ch-meta {
  @include quantity;
  font-size: 12px;
  line-height: 1;
  color: $z7;
  white-space: nowrap;
}
.ch-rule {
  height: 1px;
  background-color: $z4;
  margin-top: 10px;
}

/* 稀疏年份：大张印样（像真印出来的一张纸） */
.plates {
  display: grid;
  gap: 2px;
  margin-top: 10px;
}
.plates.one {
  grid-template-columns: 1fr;
}
.plates.two {
  grid-template-columns: repeat(2, 1fr);
}
.plate {
  position: relative;
  background-color: $paper;
  padding: 4px 4px 0;
  @include paper-fiber;
  @include press(0.995);
}
.plate-win {
  overflow: hidden;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $rule-paper;
}
.plates.one .plate-win {
  height: 232px;
}
.plates.two .plate-win {
  aspect-ratio: 3 / 4;
}
.plate-img {
  width: 100%;
  height: 100%;
}
.plate-cap {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 4px 9px;
}
.plate-date {
  @include quantity;
  flex: 0 0 auto;
  font-size: 13px;
  font-weight: 600;
  color: $ink;
}
/* 作者名（共享相册里每张都标是谁的照片） */
.plate-who {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 11.5px;
  color: $ink-dim;
  text-align: right;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 密排年份：3 列接触印相 */
.grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  grid-auto-flow: dense;
  gap: 2px;
  margin-top: 10px;
}
.cell {
  position: relative;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  background-color: $z3;

  &.tall {
    grid-row: span 2;
    aspect-ratio: auto;
  }
  &.wide {
    grid-column: span 2;
    aspect-ratio: 2 / 1;
  }
}
.cell-img {
  width: 100%;
  height: 100%;
}

/* 作者角标：纸条片压在照片左下（不盖住主体，也不抢颜色） */
.who {
  position: absolute;
  left: 4px;
  bottom: 4px;
  max-width: calc(100% - 8px);
  padding: 2px 6px;
  background-color: rgba(7, 8, 10, 0.72);
  box-sizing: border-box;
}
.who-t {
  display: block;
  font-size: 11px;
  line-height: 1.4;
  letter-spacing: 0.02em;
  color: $z9;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 管理态每张右上的「移除」小按钮（只有能移的那几张才长出来；移除 = 信号红） */
.rm {
  position: absolute;
  right: 0;
  top: 0;
  padding: 5px 8px;
  background-color: rgba(7, 8, 10, 0.78);
  box-shadow: inset 0 0 0 1px rgba(255, 107, 94, 0.55);
  @include press(0.94);
}
.rm-t {
  display: block;
  font-size: 11px;
  line-height: 1.3;
  letter-spacing: 0.04em;
  color: $sig;
}

.end {
  padding: 26px 0 20px;
}
.end-rule {
  height: 1px;
  background-color: $z4;
}
.end-t {
  display: block;
  padding-top: 12px;
  text-align: center;
  font-size: 11px;
  letter-spacing: 0.12em;
  color: $z7;
}
/* 分页失败的重试：还是那一行小字，只是整行可点并撑到 44px 点按区 */
.end-retry {
  padding: 16px 0 14px;
  line-height: 1.3;
  color: $z9;
  @include press(0.96);
}

/* 删除相册：页面底部一行（只删相册，不删照片） */
.danger {
  padding: 0 0 34px;
  border-top: 1px solid $z4;
  margin-top: 6px;
}
.danger-link {
  display: inline-block;
  padding: 14px 0 12px;
  line-height: 1.3;
  font-size: 13px;
  letter-spacing: 0.02em;
  color: $sig;
  border-bottom: 1px solid rgba(255, 107, 94, 0.5);
  @include press(0.96);
}
.danger-note {
  display: block;
  margin-top: 10px;
  font-size: 12px;
  line-height: 1.7;
  color: $z7;
}

/* 年份组：落纸（逐组 60ms） */
.settle-anim {
  animation: pr-settle 320ms $ease-settle both;
}
/* 新到的一批：逐张落纸（延迟由 inline animation-delay 给） */
.fresh {
  animation: pr-settle 320ms $ease-settle both;
}

/* ---------------- 大图脚下 ---------------- */
.viewer-foot {
  padding: 0 $gutter 28px;
}
.vf-rec {
  display: flex;
  align-items: stretch;
  background-color: $paper;
  @include paper-fiber;
}
.vf-cell {
  padding: 9px 12px;
}
.vf-cell-meta {
  flex: 1 1 auto;
  border-left: 1px solid $rule-paper;
}
.vf-year {
  @include quantity;
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: $ink;
}
.vf-meta {
  @include quantity;
  display: block;
  font-size: 12px;
  color: $ink-dim;
}

@include reduce-motion {
  .settle-anim,
  .fresh {
    animation: none;
  }
  .close,
  .bar-btn,
  .rm,
  .empty-btn,
  .end-retry,
  .danger-link,
  .plate {
    transition-duration: 1ms;
  }
}
</style>
