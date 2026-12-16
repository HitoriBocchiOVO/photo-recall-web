<script>
export default {
  onLaunch() {
    // 首版：设备即用户，这里是将来 register 的位置（阶段 1 任务 1-2）
    console.log('[photo-recall] launch')
  }
}
</script>

<style lang="scss">
/* App.vue 的全局样式拿不到 uni.scss 注入，这里写字面色值（与 uni.scss 的 zone ramp 一致） */
page,
body {
  background-color: #0c0e10;
  color: #e3e6e4;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue',
    'Microsoft YaHei', sans-serif;
  -webkit-font-smoothing: antialiased;
}

/* H5 下 uni 会包一层容器，背景色要显式透传 */
uni-page-body {
  background-color: #0c0e10;
}

/* 去掉 H5 的点击高亮 */
view,
text,
image {
  -webkit-tap-highlight-color: transparent;
}

/* 浏览器默认件也走这世界的油墨：选区、光标、滚动条 */
::selection {
  background-color: #d4006f;
  color: #f7f8f7;
}

::-webkit-scrollbar {
  width: 0;
  height: 0;
}

/* 焦点环：纸面上的细墨线，不用系统蓝 */
:focus-visible {
  outline: 2px solid #ff3d9a;
  outline-offset: 2px;
}

/* ============================================================================
   胶片颗粒（r2）：整屏一层细噪声，本地 SVG data URI，不落盘、不外链。
   固定层 + 极低透明度，滚动时不重排；只给质感，不糊照片。
   ========================================================================== */
body::after {
  content: '';
  position: fixed;
  left: 0;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 9999;
  pointer-events: none;
  opacity: 0.05;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='g' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='140' height='140' filter='url(%23g)'/></svg>");
  background-size: 140px 140px;
}

@media (prefers-reduced-motion: reduce) {
  body::after {
    opacity: 0.035;
  }
}

/* 页面切换：纸片落定（tab 之间）—— 只动 opacity：
   若这里带 transform，.page 会成为 position:fixed 子元素的包含块，tabbar / 大图查看器会错位（实测踩过） */
uni-page-body .page {
  animation: pr-page-settle 240ms cubic-bezier(0.2, 1, 0.3, 1) both;
}

@keyframes pr-page-settle {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  uni-page-body .page {
    animation: none;
  }
}

/* ============================================================================
   把 uni 内置的 toast / modal 改成本世界的纸面记录
   uni 这层 DOM 在所有端一致，重写样式即可，不自研一套全局状态。
   ========================================================================== */
.uni-toast,
.uni-sample-toast {
  background-color: #141719 !important;
  border: 1px solid #2d3337;
  border-radius: 0 !important;
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.55);
}

.uni-toast .uni-toast__content,
.uni-sample-toast .uni-sample-toast__content {
  color: #e3e6e4 !important;
  font-size: 13px !important;
  letter-spacing: 0.02em;
}

/* 确认弹窗（删除照片）：纸面 + 细线 + 信号红 */
.uni-modal {
  background-color: #e3e6e4 !important;
  border: 0 !important;
  border-radius: 0 !important;
  overflow: hidden;
  box-shadow: 0 18px 44px rgba(0, 0, 0, 0.6);
}

.uni-modal__hd .uni-modal__title,
.uni-modal .uni-modal__title {
  color: #141719 !important;
  font-weight: 600 !important;
  letter-spacing: 0.01em;
}

.uni-modal__bd,
.uni-modal .uni-modal__bd {
  color: #444c51 !important;
  font-size: 13px !important;
  line-height: 1.7 !important;
}

.uni-modal__ft,
.uni-modal .uni-modal__ft {
  border-top: 1px solid rgba(20, 23, 25, 0.24) !important;
}

.uni-modal__btn,
.uni-modal .uni-modal__btn {
  color: #444c51 !important;
  background-color: transparent !important;
  border-radius: 0 !important;
  border-top: 0 !important;
  font-size: 15px !important;
}

.uni-modal__btn:after,
.uni-modal .uni-modal__btn:after {
  border: 0 !important;
  border-left: 1px solid rgba(20, 23, 25, 0.24) !important;
}

.uni-modal__btn_primary,
.uni-modal .uni-modal__btn_primary {
  color: #b3261a !important;
  font-weight: 600 !important;
}
</style>
