<template>
  <view class="tabbar">
    <view class="tab" :class="{ on: current === 'home' }" @tap="go('home')">
      <view class="ico ico-home" :class="{ pop: current === 'home' }" />
      <text>首页</text>
    </view>
    <view class="tab" :class="{ on: current === 'timeline' }" @tap="go('timeline')">
      <view class="ico ico-timeline" :class="{ pop: current === 'timeline' }" />
      <text>时间线</text>
    </view>
    <view class="tab" :class="{ on: current === 'mine' }" @tap="go('mine')">
      <view class="ico ico-mine" :class="{ pop: current === 'mine' }" />
      <text>我的</text>
    </view>
  </view>
</template>

<script setup>
/**
 * 底部导航（自定义，不用原生 tabBar）。
 * 三格的理由：首页回答"今天看什么"、时间线回答"我有什么"、我的放数据与待做。
 * 回忆页不进 tab（它已经嵌在首页），从首页"全部 N 张"进。
 */
const props = defineProps({
  current: { type: String, default: 'home' }
})

const ROUTES = {
  home: '/pages/home/index',
  timeline: '/pages/timeline/index',
  mine: '/pages/mine/index'
}

function go(key) {
  const target = ROUTES[key]
  // 用"当前真实路由"判断是否已经在目标页，而不是用 current 这个 prop：
  // 回忆页（/pages/memory/index）也把 current 设成 home，若按 prop 判断，
  // 在回忆页点"首页"会被当成"已经在该页"直接 return —— 用户卡死出不去（实测踩到）。
  const pages = getCurrentPages()
  const cur = pages[pages.length - 1]
  const curRoute = cur && cur.route ? '/' + cur.route : ''
  if (curRoute === target) return
  uni.redirectTo({ url: target })
}
</script>

<style scoped lang="scss">
.tabbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: 72px;
  padding-bottom: env(safe-area-inset-bottom);
  display: flex;
  align-items: center;
  justify-content: space-around;
  background-color: rgba(11, 11, 15, 0.94);
  border-top: 1px solid #1a1b22;
  z-index: 50;
}

.tab {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 6px 22px;
  font-size: 11px;
  letter-spacing: 0.4px;
  color: #5d5d66;
  transition: color 0.18s ease;

  &.on {
    color: $pr-text;
  }
  &.on .ico {
    border-color: $pr-film;
    background-color: rgba(232, 185, 107, 0.16);
  }
}

.ico.pop {
  @include pop;
}
.ico {
  width: 20px;
  height: 20px;
  border: 1.6px solid currentColor;
  border-radius: 6px;
  transition: border-color 0.18s ease, background-color 0.18s ease;
}

.ico-home {
  border-radius: 4px 4px 6px 6px;
}

.ico-timeline {
  border-radius: 3px;
}

.ico-mine {
  border-radius: 50%;
}
</style>
