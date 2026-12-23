<template>
  <view class="page">
    <view class="head">
      <view class="head-main">
        <view class="head-rule"></view>
        <view class="head-top">
          <text class="legend">账号</text>
          <text class="legend">{{ mode === 'login' ? '登录' : '注册' }}</text>
        </view>
        <text class="title">{{ mode === 'login' ? '登录' : '注册账号' }}</text>
        <text class="sub">{{ sub }}</text>
      </view>
      <view class="close" @tap="back">
        <view class="x x-a"></view>
        <view class="x x-b"></view>
      </view>
    </view>

    <!-- 登录：账号 + 密码；注册：用户名 + 密码 + 确认密码 + 昵称（选填） -->
    <view class="form">
      <view class="field" v-if="mode === 'login'">
        <text class="field-k">账号</text>
        <input
          class="field-i"
          v-model="account"
          type="text"
          placeholder="用户名或手机号"
          placeholder-style="color:#5d666c"
          :maxlength="32"
          confirm-type="next"
          @confirm="submit"
        />
      </view>

      <view class="field" v-else>
        <text class="field-k">用户名</text>
        <input
          class="field-i"
          v-model="username"
          type="text"
          placeholder="3–20 位字母、数字或下划线"
          placeholder-style="color:#5d666c"
          :maxlength="20"
          confirm-type="next"
          @confirm="submit"
        />
      </view>

      <view class="field">
        <text class="field-k">密码</text>
        <input
          class="field-i"
          v-model="password"
          password
          type="text"
          :placeholder="mode === 'login' ? '请输入密码' : '8–32 位，含字母和数字'"
          placeholder-style="color:#5d666c"
          :maxlength="32"
          confirm-type="next"
          @confirm="submit"
        />
      </view>

      <view class="field" v-if="mode === 'register'">
        <text class="field-k">确认密码</text>
        <input
          class="field-i"
          v-model="password2"
          password
          type="text"
          placeholder="再输入一次密码"
          placeholder-style="color:#5d666c"
          :maxlength="32"
          confirm-type="next"
          @confirm="submit"
        />
      </view>

      <view class="field" v-if="mode === 'register'">
        <text class="field-k">昵称（选填）</text>
        <input
          class="field-i"
          v-model="nickname"
          type="text"
          placeholder="最多 20 个字，可以不填"
          placeholder-style="color:#5d666c"
          :maxlength="20"
          confirm-type="done"
          @confirm="submit"
        />
      </view>
    </view>

    <view class="primary-btn" :class="{ busy: submitting }" @tap="submit">
      {{ submitting ? '请稍候…' : mode === 'login' ? '登录' : '注册' }}
    </view>

    <view class="links">
      <!-- 找回密码：本期只有按钮与说明，不发任何请求（SPEC §0.11） -->
      <text class="link" v-if="mode === 'login'" @tap="forgot">忘记密码？</text>
      <text class="link" @tap="toggle">{{ mode === 'login' ? '还没有账号？去注册' : '已有账号？去登录' }}</text>
    </view>

    <text class="note">{{ note }}</text>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { loginAccount, registerAccount } from '@/api'

/**
 * 登录 / 注册（两种模式在同一页切换）。
 *
 * <p>口径（SPEC §0）：注册 = 把当前匿名用户就地升级成账号（同一 userId，照片零迁移）；
 * 登录成功后 token 指向账号 userId，原来匿名期间的会话被换掉。两者成功后都由 api 层换新令牌。</p>
 *
 * <p>「忘记密码？」只弹说明：短信验证码找回本期不做，不发任何请求。</p>
 */
const mode = ref('login')
const submitting = ref(false)

const account = ref('')
const password = ref('')
const username = ref('')
const password2 = ref('')
const nickname = ref('')

const sub = computed(() =>
  mode.value === 'login'
    ? '用户名或手机号 + 密码。登录后换手机也能看到同一个人的照片'
    : '把当前这个用户升级成账号，已经导入的照片一张不少'
)

const note = computed(() =>
  mode.value === 'login'
    ? '不登录也能用：匿名继续按设备保存。'
    : '用户名 3–20 位字母、数字或下划线；密码 8–32 位且同时含字母和数字。'
)

function toggle() {
  mode.value = mode.value === 'login' ? 'register' : 'login'
  // 换模式时把密码类字段清掉，别让上一种模式输入的内容误提交
  password.value = ''
  password2.value = ''
}

/** 忘记密码：只说明，不请求任何接口 */
function forgot() {
  uni.showModal({
    title: '找回密码',
    content: '短信验证码找回暂未开放，登录后可在「账号与资料」里修改密码。',
    showCancel: false,
    confirmText: '知道了'
  })
}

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

async function submit() {
  if (submitting.value) return
  const isLogin = mode.value === 'login'

  // 客户端前置校验：只挡空值与两次密码不一致，规则细节交给后端原文案
  if (isLogin) {
    if (!account.value.trim()) return toast('请输入用户名或手机号')
    if (!password.value) return toast('请输入密码')
  } else {
    if (!username.value.trim()) return toast('请输入用户名')
    if (!password.value) return toast('请输入密码')
    if (!password2.value) return toast('请再输入一次密码')
    if (password.value !== password2.value) return toast('两次密码不一致')
  }

  submitting.value = true
  try {
    if (isLogin) {
      await loginAccount(account.value.trim(), password.value)
    } else {
      await registerAccount({
        username: username.value.trim(),
        password: password.value,
        nickname: nickname.value.trim()
      })
    }
    uni.showToast({ title: isLogin ? '登录成功' : '注册成功', icon: 'none' })
    // submitting 保持 true 到返回动起来，挡住这段时间内的重复提交；
    // 但导航是异步的、可能失败（或抛错），必须有兜底复位，别让按钮永久禁用。
    setTimeout(() => {
      try {
        back()
      } catch (e) {
        // 导航抛错也要把按钮放开（下面的兜底复位已覆盖）
      }
      setTimeout(() => {
        submitting.value = false
      }, 500)
    }, 260)
  } catch (e) {
    submitting.value = false
    toast((e && e.message) || (isLogin ? '登录失败' : '注册失败'))
  }
}
</script>

<style scoped lang="scss">
.page {
  min-height: 100vh;
  background-color: $field;
  @include safelight(82%, 0%, 50%);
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

/* 关闭：方纸片 + 两笔画的 ×（照 import 页的做法） */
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

/* ---------------- 表单：一行一条细线 ---------------- */
.form {
  margin-top: 24px;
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
  font-size: 16px;
  font-family: $f-prose;
  color: $z10;
  background-color: transparent;
}

/* 唯一的洋红动作 */
.primary-btn {
  width: 100%;
  height: 52px;
  margin-top: 24px;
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

.links {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 16px;
}
.link {
  font-size: 12.5px;
  line-height: 1.5;
  color: $mag-hi;
  @include press(0.98);
}

.note {
  display: block;
  margin-top: 22px;
  font-size: 12px;
  line-height: 1.7;
  color: $z7;
}

@include reduce-motion {
  .close,
  .link,
  .primary-btn {
    transition-duration: 1ms;
  }
}
</style>
