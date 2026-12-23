<template>
  <view class="page">
    <view class="head">
      <view class="head-main">
        <view class="head-rule"></view>
        <view class="head-top">
          <text class="legend">家庭</text>
          <text class="legend">{{ loaded && !errorMsg ? roleLabel : '—' }}</text>
        </view>
        <text class="title">家庭共享</text>
        <text class="sub">一家人把挑出来的照片放到一起看</text>
      </view>
      <view class="close" @tap="back">
        <view class="x x-a"></view>
        <view class="x x-b"></view>
      </view>
    </view>

    <!-- 还在读：排线占位（不是灰块，也不出「正在加载」文字） -->
    <view v-if="loading && !loaded" class="sk-list">
      <view class="sk-row" v-for="n in 5" :key="'sk' + n">
        <view class="sk sk-print"></view>
        <view class="sk-lines">
          <view class="sk sk-line"></view>
          <view class="sk sk-line sk-line-sub"></view>
        </view>
      </view>
    </view>

    <view v-else-if="errorMsg" class="err-wrap">
      <pr-error :msg="errorMsg" @retry="reload" />
    </view>

    <!-- ---------------- 未加入：创建家庭 / 邀请码加入 ---------------- -->
    <template v-else-if="!info.inFamily">
      <view class="intro">
        <text class="intro-p">
          每个人的照片还是自己的。想把某几张给家人看，就建一个家庭，把挑出来的照片放进共享相册 —— 没放进相册的照片家人看不到。
        </text>
      </view>

      <view class="primary-btn" :class="{ busy: busyCreate }" @tap="doCreate">
        {{ busyCreate ? '请稍候…' : '创建家庭' }}
      </view>
      <text class="note">创建后你就是这个家庭的创建者：可以拉人进来、建共享相册。</text>

      <view class="join">
        <text class="block-t">或者，用邀请码加入</text>
        <view class="field">
          <text class="field-k">邀请码</text>
          <input
            class="field-i"
            v-model="codeDraft"
            type="text"
            placeholder="8 位邀请码"
            placeholder-style="color:#5d666c"
            :maxlength="8"
            confirm-type="done"
            @confirm="doJoin"
          />
        </view>
        <view class="join-btn" :class="{ busy: busyJoin }" @tap="doJoin">
          {{ busyJoin ? '请稍候…' : '加入' }}
        </view>
      </view>

      <text class="note">家庭是跨设备的长期关系，需要先注册账号（在「我的」里注册 / 登录）。</text>
    </template>

    <!-- ---------------- 已加入 ---------------- -->
    <template v-else>
      <!-- 家庭卡 -->
      <view class="fam">
        <text class="fam-name">{{ info.name || '我的家' }}</text>
        <view class="fam-meta">
          <text class="tag">{{ isOwner ? '创建者' : '成员' }}</text>
          <text class="fam-count">{{ info.memberCount || info.members.length }} 位成员</text>
        </view>
      </view>

      <!-- 成员列表 -->
      <view class="block">
        <view class="block-head">
          <text class="block-t">成员</text>
          <text class="block-lead">最多 20 人</text>
        </view>
        <view class="mems">
          <view class="mem" v-for="m in info.members" :key="'m' + m.userId">
            <view class="mem-main">
              <text class="mem-t">{{ m.name }}</text>
              <text class="tag tag-sm" v-if="m.isMe">我</text>
              <text class="tag tag-sm" v-if="m.role === 'OWNER'">创建者</text>
            </view>
            <text class="mem-rm" v-if="isOwner && !m.isMe" @tap="askRemoveMember(m)">移除</text>
          </view>
        </view>
      </view>

      <!-- 邀请码卡：所有成员都看得到，只有创建者能重新生成 -->
      <view class="block">
        <view class="block-head">
          <text class="block-t">邀请码</text>
          <text class="block-lead">发给家人，输入就能加入</text>
        </view>
        <view class="invite">
          <text class="invite-code">{{ info.inviteCode || '—' }}</text>
          <text class="invite-copy" @tap="copyInvite">复制</text>
        </view>
        <text class="invite-rotate" v-if="isOwner" @tap="askRotate">重新生成</text>
      </view>

      <!-- 共享相册 -->
      <view class="block">
        <view class="block-head block-head-row">
          <text class="block-t">共享相册</text>
          <view class="new-btn" @tap="openSheet">新建相册</view>
        </view>

        <view class="rows" v-if="albums.length">
          <view class="row" v-for="a in albums" :key="'a' + a.id" @tap="openAlbum(a)">
            <view class="row-print">
              <view class="row-win" :class="{ blank: !a.coverPhotoId }">
                <pr-image
                  v-if="a.coverPhotoId"
                  class="row-img"
                  :src="thumbUrl(a.coverPhotoId)"
                  :filter="a.coverFilterCss"
                  mode="aspectFill"
                />
              </view>
            </view>
            <view class="row-main">
              <text class="row-t">{{ a.name }}</text>
              <text class="row-s">{{ a.photoCount }} 张 · {{ a.createdByName || '未知' }}</text>
            </view>
            <view class="chev"></view>
          </view>
        </view>
        <text class="albums-empty" v-else>还没有共享相册。建一个，把挑出来的照片放进去。</text>
      </view>

      <!-- 退出 / 解散 -->
      <view class="leave">
        <view class="leave-btn" v-if="!isOwner" :class="{ busy: busyLeave }" @tap="askLeave">
          {{ busyLeave ? '请稍候…' : '退出家庭' }}
        </view>
        <text class="leave-link" v-else @tap="askLeave">{{ busyLeave ? '请稍候…' : '解散家庭' }}</text>
        <text class="note" v-if="isOwner">
          解散会删掉这个家庭的共享相册和成员关系，照片还在各自的私人相册里。
        </text>
        <text class="note" v-else>退出后家人就看不到你放进共享相册的照片了，照片还在你自己的相册里。</text>
      </view>
    </template>

    <!-- 页内浮层：新建共享相册（照账号页的抽屉语法） -->
    <view v-if="sheetOn" class="sheet" @touchmove.stop.prevent>
      <view class="sheet-mask" @tap="closeSheet"></view>
      <view class="sheet-panel">
        <text class="sheet-t">新建共享相册</text>
        <view class="s-field">
          <text class="s-k">相册名</text>
          <input
            class="s-i"
            v-model="nameDraft"
            type="text"
            placeholder="1–20 个字，例如 2024 春节"
            placeholder-style="color:#5d666c"
            :maxlength="20"
            confirm-type="done"
            @confirm="saveAlbum"
          />
        </view>
        <text class="s-note">建好以后不能再改名；同一家庭里不能有两个同名相册。</text>
        <view class="sheet-acts">
          <view class="sheet-btn" @tap="closeSheet">
            <text class="sheet-btn-t">取消</text>
          </view>
          <view class="sheet-btn sheet-btn-ok" :class="{ busy: saving }" @tap="saveAlbum">
            <text class="sheet-btn-t">{{ saving ? '请稍候…' : '建相册' }}</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import PrImage from '@/components/pr-image.vue'
import PrError from '@/components/pr-error.vue'
import { api, thumbUrl, ensureDevice } from '@/api'
import { filterCss, normalizeStrength } from '@/utils/filters'

/**
 * 家庭共享（二级页 · 无 tab-bar）。
 *
 * <p>口径（SPEC · 家庭共享相册 §0 / §1）：一个用户只属于 1 个家庭；未加入 → 创建（= OWNER）
 * 或输入 8 位邀请码加入（= VIEWER）；已加入 → 家庭卡 / 成员列表 / 邀请码卡 / 共享相册列表。
 * 共享相册对本家庭全员可见，成员把自己挑的照片放进去。</p>
 *
 * <p>错误口径：首次加载失败走整页 pr-error + 重试；之后的刷新 / 动作失败只 toast 后端原文案，
 * 不假装成功、不清屏上已有内容。</p>
 */
const loading = ref(true)
const loaded = ref(false)
const errorMsg = ref('')

const info = ref({ inFamily: false, familyId: 0, name: '', role: '', inviteCode: '', memberCount: 0, members: [] })
const albums = ref([])

const codeDraft = ref('')
const busyCreate = ref(false)
const busyJoin = ref(false)
const busyLeave = ref(false)

const isOwner = computed(() => info.value.role === 'OWNER')
const roleLabel = computed(() => {
  if (!info.value.inFamily) return '未加入'
  return isOwner.value ? '创建者' : '成员'
})

function toast(msg) {
  uni.showToast({ title: msg, icon: 'none' })
}

function normalizeFamily(f) {
  const m = f || { inFamily: false }
  const members = (m.members || []).map((it) => ({
    userId: it.userId,
    name: it.name || '未命名',
    role: it.role || 'VIEWER',
    isMe: !!it.isMe
  }))
  return {
    inFamily: !!m.inFamily,
    familyId: m.familyId || 0,
    name: m.name || '',
    role: m.role || '',
    inviteCode: m.inviteCode || '',
    memberCount: typeof m.memberCount === 'number' ? m.memberCount : members.length,
    members
  }
}

function mapAlbum(a) {
  return {
    id: a.id,
    name: a.name || '',
    createdBy: a.createdBy || 0,
    createdByName: a.createdByName || '',
    photoCount: a.photoCount || 0,
    coverPhotoId: a.coverPhotoId || 0,
    // 封面缩略图也要套滤镜（照地点列表的 coverFilterCss 写法）：原片 / 缺省 = ''
    coverFilterCss: filterCss(a.coverFilterId, a.coverFilterVersion, a.coverFilterStrength),
    // 强度 0..100：接口省略 / 空（存量行）= 100（SPEC §0.3）
    coverFilterStrength: normalizeStrength(a.coverFilterStrength)
  }
}

async function reload(opts = {}) {
  const silent = !!opts.silent && loaded.value
  if (!silent) loading.value = true
  if (!silent) errorMsg.value = ''
  try {
    await ensureDevice()
    const me = await api.familyMe()
    info.value = normalizeFamily(me)
    if (info.value.inFamily) {
      const resp = await api.albumList()
      albums.value = ((resp && resp.albums) || []).map(mapAlbum)
    } else {
      albums.value = []
    }
    loaded.value = true
    errorMsg.value = ''
  } catch (e) {
    if (!loaded.value) {
      errorMsg.value = (e && e.message) || '加载失败'
      info.value = normalizeFamily({ inFamily: false })
      albums.value = []
    } else {
      toast((e && e.message) || '刷新失败')
    }
  } finally {
    loading.value = false
  }
}

// 从相册详情删完相册回来、或换了个账号登录回来，都要重拉（silent：不闪骨架）
onShow(() => reload())

/* ---------------- 创建 / 加入 ---------------- */

async function doCreate() {
  if (busyCreate.value) return
  busyCreate.value = true
  try {
    await api.familyCreate()
    busyCreate.value = false
    toast('家庭建好了')
    await reload({ silent: true })
  } catch (e) {
    busyCreate.value = false
    toast((e && e.message) || '创建失败')
  }
}

async function doJoin() {
  if (busyJoin.value) return
  const code = (codeDraft.value || '').trim().toUpperCase()
  if (!code) {
    toast('请输入邀请码')
    return
  }
  busyJoin.value = true
  try {
    await api.familyJoin(code)
    busyJoin.value = false
    codeDraft.value = ''
    toast('加入成功')
    await reload({ silent: true })
  } catch (e) {
    busyJoin.value = false
    toast((e && e.message) || '加入失败')
  }
}

/* ---------------- 成员 / 邀请码 ---------------- */

function askRemoveMember(m) {
  uni.showModal({
    title: '移除这位成员？',
    content: `移除「${m.name}」后，他看不到了这个家庭的共享相册，他自己的照片还在他自己的相册里。`,
    confirmText: '移除',
    confirmColor: '#FF7A45',
    cancelText: '取消',
    success: async (r) => {
      if (!r.confirm) return
      try {
        await api.familyRemoveMember(m.userId)
        toast('已移除')
        await reload({ silent: true })
      } catch (e) {
        toast((e && e.message) || '移除失败')
      }
    }
  })
}

function copyInvite() {
  const code = info.value.inviteCode
  if (!code) return
  uni.setClipboardData({
    data: code,
    success: () => toast('邀请码已复制'),
    fail: () => toast('复制失败')
  })
}

function askRotate() {
  uni.showModal({
    title: '重新生成邀请码？',
    content: '旧的邀请码会立即失效，已经加入的成员不受影响。',
    confirmText: '重新生成',
    confirmColor: '#FF7A45',
    cancelText: '取消',
    success: async (r) => {
      if (!r.confirm) return
      try {
        const res = (await api.familyRotateInvite()) || {}
        if (res.inviteCode) info.value.inviteCode = res.inviteCode
        toast('邀请码已更新')
      } catch (e) {
        toast((e && e.message) || '生成失败')
      }
    }
  })
}

/* ---------------- 退出 / 解散 ---------------- */

function askLeave() {
  const owner = isOwner.value
  uni.showModal({
    title: owner ? '解散这个家庭？' : '退出家庭？',
    content: owner
      ? '解散会删掉家庭里的所有共享相册和成员关系；照片还在各自的私人相册里，不会被删。'
      : '退出后家人就看不到你放进共享相册的照片了；你放进去的照片还在你自己的相册里。',
    confirmText: owner ? '解散' : '退出',
    confirmColor: '#FF7A45',
    cancelText: '取消',
    success: async (r) => {
      if (!r.confirm) return
      busyLeave.value = true
      try {
        await api.familyLeave()
        busyLeave.value = false
        toast(owner ? '家庭已解散' : '已退出家庭')
        await reload({ silent: true })
      } catch (e) {
        busyLeave.value = false
        toast((e && e.message) || '操作失败')
      }
    }
  })
}

/* ---------------- 新建相册（页内浮层） ---------------- */

const sheetOn = ref(false)
const nameDraft = ref('')
const saving = ref(false)

function openSheet() {
  nameDraft.value = ''
  sheetOn.value = true
}

function closeSheet() {
  if (saving.value) return
  sheetOn.value = false
}

async function saveAlbum() {
  if (saving.value) return
  const name = (nameDraft.value || '').trim()
  if (!name) {
    toast('相册名不能为空')
    return
  }
  saving.value = true
  try {
    await api.albumCreate(name)
    saving.value = false
    sheetOn.value = false
    toast('相册建好了')
    await reload({ silent: true })
  } catch (e) {
    // 失败不关浮层、不假装成功：只 toast 后端原文案（重名 / 太长都在这里）
    saving.value = false
    toast((e && e.message) || '新建失败')
  }
}

/* ---------------- 进相册 ---------------- */

function openAlbum(a) {
  if (!a || !a.id) return
  uni.navigateTo({
    url:
      '/pages/family/timeline?id=' +
      a.id +
      '&name=' +
      encodeURIComponent(a.name || '') +
      '&creator=' +
      (a.createdBy || 0) +
      '&owner=' +
      (isOwner.value ? 1 : 0)
  })
}

function back() {
  // 优先原路返回（从「我的」进来的就回我的）；直接打开 / 刷新时页面栈只有 1 层，
  // H5 上 navigateBack 会静默无效（连 fail 都不触发）→ 显式 redirectTo 兜底到「我的」
  let stackLen = 0
  try {
    stackLen = (typeof getCurrentPages === 'function' && getCurrentPages() && getCurrentPages().length) || 0
  } catch (e) {
    stackLen = 0
  }
  if (stackLen > 1) {
    uni.navigateBack({ fail: () => uni.redirectTo({ url: '/pages/mine/index' }) })
  } else {
    uni.redirectTo({ url: '/pages/mine/index' })
  }
}
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background-color: $field;
  @include safelight(80%, 0%, 50%);
  background-size: 100% 320px;
  background-repeat: no-repeat;
  padding: 30px $gutter 40px;
  box-sizing: border-box;
}

/* ---------------- 抬头 ---------------- */
.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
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
  padding-top: 8px;
}
.legend {
  @include legend;
  color: $z7;
}
.title {
  display: block;
  margin-top: 14px;
  font-size: 26px;
  line-height: 1.15;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: $z10;
}
.sub {
  display: block;
  margin-top: 7px;
  font-size: 12.5px;
  line-height: 1.6;
  color: $text-mid;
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

/* ---------------- 骨架：排线 ---------------- */
.sk-list {
  margin-top: 20px;
  border-top: 1px solid $z4;
}
.sk-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 76px;
  padding: 12px 2px;
  border-bottom: 1px solid $z4;
}
.sk {
  @include hatch-skeleton;
}
.sk-print {
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
}
.sk-lines {
  flex: 1 1 auto;
  min-width: 0;
}
.sk-line {
  height: 12px;
  width: 46%;
}
.sk-line-sub {
  margin-top: 8px;
  width: 30%;
}

.err-wrap {
  padding: 0;
}

/* ---------------- 未加入 ---------------- */
.intro {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid $z4;
}
.intro-p {
  display: block;
  font-size: 13px;
  line-height: 1.75;
  color: $text-mid;
}
/* 唯一的洋红动作：创建家庭 */
.primary-btn {
  width: 100%;
  height: 52px;
  margin-top: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: $mag;
  color: $z10;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.04em;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);
  @include press(0.985);

  &.busy {
    opacity: 0.6;
  }
}
.note {
  display: block;
  margin-top: 12px;
  font-size: 12px;
  line-height: 1.7;
  color: $z7;
}

.join {
  margin-top: 26px;
  padding-top: 18px;
  border-top: 1px solid $z4;
}
.field {
  padding: 12px 0 10px;
  border-bottom: 1px solid $z4;
}
.field-k {
  display: block;
  @include legend;
  color: $z7;
}
.field-i {
  margin-top: 6px;
  height: 32px;
  line-height: 32px;
  font-size: 18px;
  font-family: $f-mono;
  letter-spacing: 0.16em;
  color: $z10;
  background-color: transparent;
}
/* 次要动作：中性暗面按钮（洋红留给「创建家庭」那一颗） */
.join-btn {
  width: 100%;
  height: 50px;
  margin-top: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z5;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z9;
  @include press(0.985);

  &.busy {
    opacity: 0.6;
  }
}

/* ---------------- 已加入：家庭卡 ---------------- */
.fam {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid $z4;
}
.fam-name {
  display: block;
  font-size: 22px;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z9;
  overflow-wrap: break-word;
}
.fam-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}
.tag {
  flex: 0 0 auto;
  padding: 3px 7px;
  font-size: 11px;
  line-height: 1.2;
  letter-spacing: 0.06em;
  color: $z7;
  box-shadow: inset 0 0 0 1px $z5;
  white-space: nowrap;
}
.tag-sm {
  padding: 2px 6px;
  font-size: 11px;
}
.fam-count {
  @include quantity;
  font-size: 12px;
  line-height: 1.2;
  color: $z7;
}

/* ---------------- 区块 ---------------- */
.block {
  padding-top: 26px;
}
.block-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.block-head-row {
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.block-t {
  display: block;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: $z9;
}
.block-lead {
  font-size: 12px;
  color: $z7;
}

/* 成员行 */
.mems {
  margin-top: 12px;
  border-top: 1px solid $z4;
}
.mem {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 52px;
  padding: 10px 2px;
  border-bottom: 1px solid $z4;
}
.mem-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}
.mem-t {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: $z9;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* 移除成员 = 删关系，走信号红（不是洋红） */
.mem-rm {
  flex: 0 0 auto;
  padding: 10px 0 10px 14px;
  line-height: 1.3;
  font-size: 12.5px;
  color: $sig;
  @include press(0.96);
}

/* 邀请码卡 */
.invite {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  padding: 14px 0;
  border-top: 1px solid $z4;
  border-bottom: 1px solid $z4;
}
.invite-code {
  @include quantity;
  font-size: 30px;
  line-height: 1;
  font-weight: 600;
  letter-spacing: 0.16em;
  color: $z10;
}
.invite-copy {
  flex: 0 0 auto;
  min-height: 44px;
  padding: 0 16px;
  display: flex;
  align-items: center;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z5;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z9;
  @include press(0.96);
}
.invite-rotate {
  display: inline-block;
  margin-top: 10px;
  padding: 12px 0;
  line-height: 1.3;
  font-size: 12.5px;
  letter-spacing: 0.02em;
  color: $mag-hi;
  border-bottom: 1px solid rgba(255, 61, 154, 0.5);
  @include press(0.96);
}

/* 共享相册区 */
.new-btn {
  flex: 0 0 auto;
  min-height: 44px;
  padding: 0 16px;
  display: flex;
  align-items: center;
  background-color: $mag;
  color: $z10;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.04em;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);
  @include press(0.96);
}
.albums-empty {
  display: block;
  margin-top: 12px;
  padding-top: 14px;
  border-top: 1px solid $z4;
  font-size: 12.5px;
  line-height: 1.7;
  color: $z7;
}
.rows {
  margin-top: 12px;
  border-top: 1px solid $z4;
}
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 76px;
  padding: 12px 2px;
  border-bottom: 1px solid $z4;
  @include press(0.995);
}
/* 封面 = 一张小印样：纸面 + 4px 纸边 + 照片窗口（与地点列表同一个做法） */
.row-print {
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  padding: 4px;
  box-sizing: border-box;
  background-color: $paper;
  @include paper-fiber;
}
.row-win {
  width: 100%;
  height: 100%;
  overflow: hidden;
  box-sizing: border-box;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $rule-paper;

  &.blank {
    box-shadow: none;
    border: 1px dashed $z5;
  }
}
.row-img {
  width: 100%;
  height: 100%;
}
.row-main {
  flex: 1 1 auto;
  min-width: 0;
}
.row-t {
  display: block;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: $z9;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.row-s {
  display: block;
  margin-top: 5px;
  @include quantity;
  font-size: 12px;
  line-height: 1.2;
  color: $z7;
}
.chev {
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  border-right: 1.2px solid $z7;
  border-top: 1.2px solid $z7;
  transform: rotate(45deg);
}

/* ---------------- 退出 / 解散 ---------------- */
.leave {
  padding-top: 28px;
}
/* 退出家庭：中性暗面按钮（自己离开，不是删除） */
.leave-btn {
  width: 100%;
  height: 50px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z5;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z9;
  @include press(0.985);

  &.busy {
    opacity: 0.6;
  }
}
/* 解散家庭 = 删，信号红 */
.leave-link {
  display: inline-block;
  padding: 14px 0;
  line-height: 1.3;
  font-size: 13px;
  letter-spacing: 0.02em;
  color: $sig;
  border-bottom: 1px solid rgba(255, 107, 94, 0.5);
  @include press(0.96);
}

/* ---------------- 页内浮层（照账号页的抽屉语法） ---------------- */
.sheet {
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
.sheet-mask {
  position: absolute;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  background-color: $z0;
  opacity: 0.55;
}
.sheet-panel {
  position: relative;
  padding: 18px $gutter 24px;
  background-color: $z2;
  border-top: 1px solid $z4;
  box-shadow: 0 -14px 34px rgba(0, 0, 0, 0.55);
  animation: pr-sheet-in 240ms $ease-settle both;
}
@keyframes pr-sheet-in {
  from {
    transform: translateY(18px);
    opacity: 0;
  }
  to {
    transform: none;
    opacity: 1;
  }
}
.sheet-t {
  display: block;
  font-size: 17px;
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z10;
}
.s-field {
  padding: 12px 0 10px;
  margin-top: 14px;
  border-top: 1px solid $z4;
  border-bottom: 1px solid $z4;
}
.s-k {
  display: block;
  @include legend;
  color: $z7;
}
.s-i {
  margin-top: 6px;
  height: 32px;
  line-height: 32px;
  font-size: 16px;
  font-family: $f-prose;
  color: $z10;
  background-color: transparent;
}
.s-note {
  display: block;
  margin-top: 12px;
  font-size: 12px;
  line-height: 1.7;
  color: $z7;
}
.sheet-acts {
  display: flex;
  gap: 12px;
  margin-top: 18px;
}
.sheet-btn {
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
.sheet-btn-t {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: $z9;
}
/* 唯一的洋红动作：建相册 */
.sheet-btn-ok {
  background-color: $mag;
  box-shadow: inset 0 0 0 1px rgba(247, 248, 247, 0.14);

  .sheet-btn-t {
    color: $z10;
  }
  &.busy {
    opacity: 0.6;
  }
}

@include reduce-motion {
  .close,
  .primary-btn,
  .join-btn,
  .new-btn,
  .invite-copy,
  .invite-rotate,
  .mem-rm,
  .leave-btn,
  .leave-link,
  .row,
  .sheet-btn {
    transition-duration: 1ms;
  }
  .sheet-panel {
    animation-duration: 1ms;
  }
}
</style>
