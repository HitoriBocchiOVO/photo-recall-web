<template>
  <view class="page">
    <view class="head">
      <view class="head-main">
        <view class="head-rule"></view>
        <view class="head-top">
          <text class="legend">账号</text>
          <text class="legend">{{ loaded ? (me.registered ? '已注册' : '匿名') : '—' }}</text>
        </view>
        <text class="title">账号与资料</text>
        <text class="sub">头像、昵称、手机号与密码都在这一页</text>
      </view>
      <view class="close" @tap="back">
        <view class="x x-a"></view>
        <view class="x x-b"></view>
      </view>
    </view>

    <!-- 读取失败：排线交叉 + 重试（照 pr-error 的既有做法） -->
    <view v-if="loadErr && !loaded" class="err-wrap">
      <pr-error :msg="loadErr" @retry="loadMe" />
    </view>

    <!-- 还在读：排线占位，不出「正在加载」文字 -->
    <view v-else-if="!loaded" class="sk-rows">
      <view class="sk sk-row" v-for="n in 4" :key="'sk' + n"></view>
    </view>

    <!-- 未注册（匿名用户）：说明 + 唯一主动作 -->
    <view v-else-if="!me.registered" class="guest">
      <text class="guest-t">还没有账号</text>
      <text class="guest-p">注册后换手机也能看到这些照片。</text>
      <view class="primary-btn" @tap="goLogin">注册 / 登录</view>
    </view>

    <!-- 已注册：头像 / 昵称 / 用户名 / 手机号 / 修改密码 + 退出登录 -->
    <view v-else class="rows">
      <view class="row" @tap="pickAvatar">
        <text class="row-t">头像</text>
        <view class="row-right">
          <view class="ava">
            <image v-if="avaUrl" class="ava-img" :src="avaUrl" mode="aspectFill" />
            <view v-else class="ava-ph">
              <view class="plus plus-h"></view>
              <view class="plus plus-v"></view>
            </view>
          </view>
          <text class="row-act">{{ uploading ? '上传中…' : '更换头像' }}</text>
        </view>
      </view>

      <view class="row" @tap="openNick">
        <text class="row-t">昵称</text>
        <view class="row-right">
          <text class="row-v" :class="{ dim: !me.nickname }">{{ me.nickname || '未设置' }}</text>
          <view class="chev"></view>
        </view>
      </view>

      <view class="row row-static">
        <text class="row-t">用户名</text>
        <text class="row-v">{{ me.username || '—' }}</text>
      </view>

      <view class="row" @tap="openPhone">
        <text class="row-t">手机号</text>
        <view class="row-right">
          <text class="row-v" :class="{ dim: !me.phone }">{{ me.phone ? phoneMasked : '未绑定' }}</text>
          <text class="row-act">{{ me.phone ? '换绑' : '绑定手机号' }}</text>
          <view class="chev"></view>
        </view>
      </view>

      <view class="row" @tap="openPwd">
        <text class="row-t">修改密码</text>
        <view class="row-right">
          <view class="chev"></view>
        </view>
      </view>

      <text class="note">绑定手机号后，可以用「手机号 + 密码」登录。本期不发短信验证码。</text>

      <view class="logout" :class="{ busy: loggingOut }" @tap="doLogout">{{ loggingOut ? '请稍候…' : '退出登录' }}</view>
      <text class="note">退出后本机回到匿名会话（时间线是空的）；账号和照片还在服务端，重新登录就能看到。</text>
    </view>

    <!-- 页内浮层：改昵称 / 绑手机号 / 改密码 -->
    <view v-if="sheet" class="sheet" @touchmove.stop.prevent>
      <view class="sheet-mask" @tap="closeSheet"></view>
      <view class="sheet-panel">
        <text class="sheet-t">{{ sheetTitle }}</text>

        <!-- 改昵称 -->
        <template v-if="sheet === 'nick'">
          <view class="s-field">
            <text class="s-k">昵称</text>
            <input
              class="s-i"
              v-model="nickDraft"
              type="text"
              placeholder="1–20 个字"
              placeholder-style="color:#5d666c"
              :maxlength="20"
              confirm-type="done"
              @confirm="saveSheet"
            />
          </view>
        </template>

        <!-- 绑定 / 换绑手机号 -->
        <template v-else-if="sheet === 'phone'">
          <view class="s-field">
            <text class="s-k">手机号</text>
            <input
              class="s-i"
              v-model="phoneDraft"
              type="number"
              placeholder="11 位手机号"
              placeholder-style="color:#5d666c"
              :maxlength="11"
              confirm-type="done"
              @confirm="saveSheet"
            />
          </view>
        </template>

        <!-- 修改密码：原密码 / 新密码 / 确认新密码 -->
        <template v-else>
          <view class="s-field">
            <text class="s-k">原密码</text>
            <input
              class="s-i"
              v-model="oldPwd"
              password
              type="text"
              placeholder="请输入原密码"
              placeholder-style="color:#5d666c"
              :maxlength="32"
            />
          </view>
          <view class="s-field">
            <text class="s-k">新密码</text>
            <input
              class="s-i"
              v-model="newPwd"
              password
              type="text"
              placeholder="8–32 位，含字母和数字"
              placeholder-style="color:#5d666c"
              :maxlength="32"
            />
          </view>
          <view class="s-field">
            <text class="s-k">确认新密码</text>
            <input
              class="s-i"
              v-model="newPwd2"
              password
              type="text"
              placeholder="再输入一次新密码"
              placeholder-style="color:#5d666c"
              :maxlength="32"
              confirm-type="done"
              @confirm="saveSheet"
            />
          </view>
          <text class="s-note">改完以后其它设备上的旧登录会失效，本机自动换成新登录。</text>
        </template>

        <view class="sheet-acts">
          <view class="sheet-btn" @tap="closeSheet">
            <text class="sheet-btn-t">取消</text>
          </view>
          <view class="sheet-btn sheet-btn-ok" :class="{ busy: saving }" @tap="saveSheet">
            <text class="sheet-btn-t">{{ saving ? '请稍候…' : sheetOkText }}</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import PrError from '@/components/pr-error.vue'
import {
  api,
  ensureDevice,
  avatarSrc,
  uploadAvatar,
  changePassword,
  logoutAccount
} from '@/api'

/**
 * 账号与资料（二级页 · 无 tab-bar）。
 *
 * <p>口径（SPEC §0 / §1）：未注册 = 匿名用户 → 只在页内给「注册 / 登录」入口；
 * 已注册 → 头像（H5 canvas 中心裁方 256×256 JPEG q80；App 走 plus.zip.compressImage）、
 * 昵称、只读用户名、手机号（打码显示，未绑可绑、已绑可换绑）、修改密码（成功后 api 层换新令牌）、
 * 退出登录（api 层 clearToken + 建新匿名会话，然后回「我的」）。</p>
 *
 * <p>所有请求失败只 toast 后端原文案，浮层不关、不假装成功。</p>
 */
const me = ref({ id: 0, registered: false })
const loaded = ref(false)
const loadErr = ref('')
const uploading = ref(false)
const loggingOut = ref(false)

const avaUrl = computed(() => avatarSrc(me.value.avatarUrl))
const phoneMasked = computed(() => {
  const p = me.value.phone || ''
  return p ? p.slice(0, 3) + '****' + p.slice(-4) : ''
})

/* ---------------- 读取 ---------------- */
async function loadMe() {
  loadErr.value = ''
  try {
    await ensureDevice()
    const u = await api.me()
    me.value = u || { id: 0, registered: false }
    loaded.value = true
    return true
  } catch (e) {
    // 第一次进来失败 → 走错误态（排线交叉 + 重试）；之后的刷新失败只 toast，别把已有资料清掉
    if (!loaded.value) {
      loadErr.value = (e && e.message) || '连不上服务器'
    } else {
      uni.showToast({ title: (e && e.message) || '刷新失败', icon: 'none' })
    }
    return false
  }
}

onShow(loadMe)

function toast(msg) {
  uni.showToast({ title: msg, icon: 'none' })
}

/** 返回：有上一页就原路返回，直接打开/刷新（栈只有 1 层）时兜底回「我的」 */
function back() {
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

function goLogin() {
  uni.navigateTo({ url: '/pages/login/index' })
}

/* ---------------- 头像：选图 → 压成正方形 256×256 JPEG q80 → 上传 ---------------- */

// App（service 层没有 DOM/canvas）走 plus.zip.compressImage；H5 用 canvas 中心裁方。
// 与 pages/import/index.vue 的 IS_APP 分支同一套条件编译。
// #ifdef APP-PLUS
const IS_APP = true
// #endif
// #ifndef APP-PLUS
const IS_APP = false
// #endif

/** H5：中心裁方 → 256×256 JPEG q80 → Blob 地址（上传完要 revoke）。 */
function compressAvatarOnH5(path) {
  // #ifdef H5
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      try {
        const side = Math.min(img.width, img.height)
        const sx = Math.floor((img.width - side) / 2)
        const sy = Math.floor((img.height - side) / 2)
        const c = document.createElement('canvas')
        c.width = 256
        c.height = 256
        c.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, 256, 256)
        c.toBlob(
          (blob) => (blob ? resolve(URL.createObjectURL(blob)) : reject(new Error('头像编码失败'))),
          'image/jpeg',
          0.8
        )
      } catch (e) {
        reject(new Error('头像压缩失败'))
      }
    }
    img.onerror = () => reject(new Error('图片解码失败'))
    img.src = path
  })
  // #endif
  // #ifndef H5
  return Promise.reject(new Error('当前环境不支持 canvas 压缩头像'))
  // #endif
}

/** App：HTML5+ 原生压缩到 256×256 JPEG q80，返回本机绝对路径。 */
function compressAvatarOnApp(src) {
  // #ifdef APP-PLUS
  return new Promise((resolve, reject) => {
    const dst = '_doc/pr-avatar-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg'
    plus.zip.compressImage(
      { src, dst, overwrite: true, width: '256px', height: '256px', quality: 80 },
      () => {
        try {
          resolve(plus.io.convertLocalFileSystemURL(dst))
        } catch (e) {
          resolve(dst)
        }
      },
      (err) => reject(new Error((err && err.message) || '头像压缩失败'))
    )
  })
  // #endif
  // #ifndef APP-PLUS
  return Promise.reject(new Error('当前环境不支持原生压缩头像'))
  // #endif
}

function removeTempFile(path) {
  // #ifdef APP-PLUS
  try {
    plus.io.resolveLocalFileSystemURL(path, (entry) => entry.remove(), () => {})
  } catch (e) {
    // 删不掉就算了，不影响上传
  }
  // #endif
}

function pickAvatar() {
  if (uploading.value) return
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: async (res) => {
      const path = (res.tempFilePaths && res.tempFilePaths[0]) || ''
      if (!path) return
      uploading.value = true
      let objUrl = ''
      let compressed = ''
      try {
        if (IS_APP) {
          compressed = await compressAvatarOnApp(path)
        } else {
          objUrl = await compressAvatarOnH5(path)
          compressed = objUrl
        }
        await uploadAvatar(compressed)
        if (await loadMe()) toast('头像已更新')
      } catch (e) {
        toast((e && e.message) || '头像上传失败')
      } finally {
        if (objUrl) URL.revokeObjectURL(objUrl)
        if (IS_APP && compressed) removeTempFile(compressed)
        uploading.value = false
      }
    }
  })
}

/* ---------------- 页内浮层：改昵称 / 绑手机号 / 改密码 ---------------- */
const sheet = ref('') // '' | 'nick' | 'phone' | 'pwd'
const saving = ref(false)
const nickDraft = ref('')
const phoneDraft = ref('')
const oldPwd = ref('')
const newPwd = ref('')
const newPwd2 = ref('')

const sheetTitle = computed(
  () => ({ nick: '修改昵称', phone: me.value.phone ? '换绑手机号' : '绑定手机号', pwd: '修改密码' }[sheet.value] || '')
)
const sheetOkText = computed(
  () => ({ nick: '保存', phone: me.value.phone ? '换绑' : '绑定', pwd: '修改密码' }[sheet.value] || '保存')
)

function openNick() {
  nickDraft.value = me.value.nickname || ''
  sheet.value = 'nick'
}
function openPhone() {
  phoneDraft.value = ''
  sheet.value = 'phone'
}
function openPwd() {
  oldPwd.value = ''
  newPwd.value = ''
  newPwd2.value = ''
  sheet.value = 'pwd'
}
function closeSheet() {
  if (saving.value) return
  sheet.value = ''
}

async function saveSheet() {
  if (saving.value) return

  if (sheet.value === 'nick') {
    const nick = nickDraft.value.trim()
    if (!nick) return toast('请输入昵称')
    saving.value = true
    try {
      await api.updateProfile(nick)
      if (await loadMe()) {
        sheet.value = ''
        toast('已保存')
      }
    } catch (e) {
      toast((e && e.message) || '保存失败')
    } finally {
      saving.value = false
    }
    return
  }

  if (sheet.value === 'phone') {
    const phone = phoneDraft.value.trim()
    if (!phone) return toast('请输入手机号')
    // 纯格式校验：挡住三位数这类明显不合法的输入，省一次网络往返（规则细节仍以后端为准）
    if (!/^1[3-9]\d{9}$/.test(phone)) return toast('请输入正确的 11 位手机号')
    saving.value = true
    try {
      await api.bindPhone(phone)
      if (await loadMe()) {
        sheet.value = ''
        toast('手机号已绑定')
      }
    } catch (e) {
      toast((e && e.message) || '绑定失败')
    } finally {
      saving.value = false
    }
    return
  }

  // 改密码：前端只验非空与两次一致，规则细节用后端原文案
  if (!oldPwd.value) return toast('请输入原密码')
  if (!newPwd.value) return toast('请输入新密码')
  if (!newPwd2.value) return toast('请再输入一次新密码')
  if (newPwd.value !== newPwd2.value) return toast('两次密码不一致')
  saving.value = true
  try {
    // api 层已用后端返回的新令牌替换本地令牌（旧令牌全部失效）
    await changePassword(oldPwd.value, newPwd.value)
    sheet.value = ''
    toast('密码已修改')
  } catch (e) {
    toast((e && e.message) || '修改失败')
  } finally {
    saving.value = false
  }
}

/* ---------------- 退出登录 ---------------- */
function doLogout() {
  if (loggingOut.value) return
  uni.showModal({
    title: '退出登录',
    content: '退出后本机回到匿名会话，时间线是空的；账号和照片还在服务端，重新登录就能看到。',
    confirmText: '退出',
    confirmColor: '#FF7A45',
    cancelText: '取消',
    success: async (r) => {
      if (!r.confirm) return
      loggingOut.value = true
      try {
        // api 层：吊销令牌 → clearToken → ensureDevice 建新匿名会话
        await logoutAccount()
      } catch (e) {
        toast((e && e.message) || '退出失败')
      } finally {
        loggingOut.value = false
      }
      uni.redirectTo({ url: '/pages/mine/index' })
    }
  })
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
  font-size: 24px;
  line-height: 1.2;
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
.close {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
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

.err-wrap {
  padding: 0;
  margin-top: 18px;
}

/* ---------------- 排线占位 ---------------- */
.sk-rows {
  margin-top: 22px;
  border-top: 1px solid $z4;
}
.sk-row {
  height: 58px;
  margin-top: 1px;
  @include hatch-skeleton;
}

/* ---------------- 未注册 ---------------- */
.guest {
  margin-top: 24px;
  padding-top: 20px;
  border-top: 1px solid $z4;
}
.guest-t {
  display: block;
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: $z10;
}
.guest-p {
  display: block;
  margin-top: 8px;
  font-size: 12.5px;
  line-height: 1.7;
  color: $text-mid;
}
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

/* ---------------- 资料行 ---------------- */
.rows {
  margin-top: 22px;
  border-top: 1px solid $z4;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 58px;
  padding: 10px 2px;
  border-bottom: 1px solid $z4;
  @include press(0.995);
}
.row-static {
  /* 只读行：不可点，取消按下的手感，也不带箭头 */
  transition: none;

  &:active {
    transform: none;
  }
}
.row-t {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: $z9;
}
.row-right {
  flex: 0 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}
.row-v {
  font-size: 13px;
  color: $text-mid;
  text-align: right;

  &.dim {
    color: $z7;
  }
}
.row-act {
  font-size: 12px;
  color: $mag-hi;
}
.chev {
  flex: 0 0 auto;
  width: 8px;
  height: 8px;
  border-right: 1.2px solid $z7;
  border-top: 1.2px solid $z7;
  transform: rotate(45deg);
}

/* 头像：圆形窗口（SPEC 要求圆头像）+ 未设置时的空白底片 */
.ava {
  flex: 0 0 auto;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  overflow: hidden;
  background-color: $z3;
  box-shadow: inset 0 0 0 1px $z4;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.ava-img {
  width: 100%;
  height: 100%;
  display: block;
  border-radius: 50%;
}
.ava-ph {
  position: relative;
  width: 24px;
  height: 24px;
}
.plus {
  position: absolute;
  background-color: $z6;
}
.plus-h {
  left: 0;
  top: 50%;
  width: 24px;
  height: 1px;
}
.plus-v {
  top: 0;
  left: 50%;
  width: 1px;
  height: 24px;
}

.note {
  display: block;
  margin-top: 14px;
  font-size: 12px;
  line-height: 1.7;
  color: $z7;
}

/* 退出登录：中性暗面按钮（不是删除，不给信号红） */
.logout {
  width: 100%;
  height: 50px;
  margin-top: 26px;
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

/* ---------------- 页内浮层（底部暗纸，照 pr-filter-sheet 的抽屉语法） ---------------- */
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
  border-bottom: 1px solid $z4;

  &:first-of-type {
    margin-top: 14px;
    border-top: 1px solid $z4;
  }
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
/* 唯一的洋红动作：保存 / 绑定 / 修改密码 */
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
  .row,
  .close,
  .primary-btn,
  .logout,
  .sheet-btn {
    transition-duration: 1ms;
  }
  .sheet-panel {
    animation-duration: 1ms;
  }
}
</style>
