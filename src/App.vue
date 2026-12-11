<script>
export default {
  onLaunch() {
    // 首版：设备即用户，这里是将来 register 的位置（阶段 1 任务 1-2）
    console.log('[photo-recall] launch')
  }
}
</script>

<style lang="scss">
/* App.vue 的全局样式拿不到 uni.scss 注入，所以这里不用 mixin，直接写纯 CSS 动画。 */
/* 全局底色：情绪产品要"一屏一黑到底"，任何白闪都会破坏沉浸 */
page,
body {
  background-color: #0B0B0F;
  color: #F2F0EB;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue',
    'Microsoft YaHei', sans-serif;
  -webkit-font-smoothing: antialiased;
}

/* H5 下 uni 会包一层容器，背景色要显式透传 */
uni-page-body {
  background-color: #0B0B0F;
}

/* 去掉 H5 的点击高亮，避免按钮出现灰框 */
view,
text,
image {
  -webkit-tap-highlight-color: transparent;
}

/* 页面切换淡入（tab 之间）：只动 opacity，避免整屏重绘 */
uni-page-body .page {
  animation: pr-page-in 240ms cubic-bezier(0.22, 0.61, 0.36, 1) both;
}

@keyframes pr-page-in {
  from { opacity: 0; }
  to   { opacity: 1; }
}

/* ============================================================================
   C3：把 uni 内置的 toast / modal 改成本 App 的暗色胶片风
   不做自研 toast 组件的理由：uni 的这层 DOM 结构在所有端都一致，
   重写样式即可达到"同一气质"，省下一套全局状态管理。
   ========================================================================== */
.uni-toast,
.uni-sample-toast {
  background-color: rgba(20, 21, 27, 0.96) !important;
  border: 1px solid #2a2b35;
  border-radius: 14px !important;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
}

.uni-toast .uni-toast__content,
.uni-sample-toast .uni-sample-toast__content {
  color: #f2f0eb !important;
  font-size: 13px !important;
  letter-spacing: 0.2px;
}

/* 确认弹窗（删除照片） */
.uni-modal {
  background-color: #15161c !important;
  border: 1px solid #2a2b35;
  border-radius: 18px !important;
  overflow: hidden;
}
.uni-modal__hd .uni-modal__title,
.uni-modal .uni-modal__title {
  color: #f2f0eb !important;
  font-weight: 600 !important;
}
.uni-modal__bd,
.uni-modal .uni-modal__bd {
  color: #8a8a93 !important;
  font-size: 13px !important;
  line-height: 1.7 !important;
}
.uni-modal__btn,
.uni-modal .uni-modal__btn {
  color: #8a8a93 !important;
  background-color: transparent !important;
  border-top: 1px solid #24252e !important;
  font-size: 15px !important;
}
/* "删除"这个确认键是红色的，其余仍是中性灰 */
.uni-modal__btn_primary,
.uni-modal .uni-modal__btn_primary {
  color: #ff7a45 !important;
  font-weight: 600 !important;
}
</style>
