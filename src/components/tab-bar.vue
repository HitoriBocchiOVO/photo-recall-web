<template>
  <view class="tabbar">
    <view class="tab" :class="{ on: current === 'home' }" @tap="go('home')">
      <view class="tick"></view>
      <svg class="ico" :class="{ pop: current === 'home' }" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="square">
        <rect x="4.5" y="3.5" width="15" height="17" />
        <path d="M4.5 15.5h15" />
      </svg>
      <text class="lab">首页</text>
    </view>
    <view class="tab" :class="{ on: current === 'timeline' }" @tap="go('timeline')">
      <view class="tick"></view>
      <svg class="ico" :class="{ pop: current === 'timeline' }" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="square">
        <rect x="4.5" y="4.5" width="15" height="15" />
        <path d="M12 4.5v15M4.5 12h15" />
      </svg>
      <text class="lab">时间线</text>
    </view>
    <view class="tab" :class="{ on: current === 'mine' }" @tap="go('mine')">
      <view class="tick"></view>
      <svg class="ico" :class="{ pop: current === 'mine' }" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="square">
        <rect x="4.5" y="4.5" width="15" height="15" />
        <path d="M7.5 9.5h9M7.5 12.5h5M7.5 15.5h9" />
      </svg>
      <text class="lab">我的</text>
    </view>
  </view>
</template>

<script setup>
/**
 * 底部导航（自定义，不用原生 tabBar）。
 * 三格的理由：首页回答"今天看什么"、时间线回答"我有什么"、我的放数据与待做。
 * 回忆页不进 tab（它已经嵌在首页），从首页"全部 N 张"进。
 *
 * 三个图形是同一支笔画的（1.4 描边、方正笔画）：一帧印相 / 一张接触印相网格 / 一张记录卡。
 */
defineProps({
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
  height: 64px;
  padding-bottom: env(safe-area-inset-bottom);
  display: flex;
  align-items: stretch;
  justify-content: space-around;
  background-color: $z1;
  border-top: 1px solid $z4;
  z-index: 50;
}

.tab {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  color: $z7;
  transition: color 180ms $ease-out;

  &.on {
    color: $text;
  }
}

/* 当前 tab：顶部细线上那一小段洋红 —— 过滤器上的刻度 */
.tick {
  position: absolute;
  top: -1px;
  left: 50%;
  width: 0;
  height: 2px;
  margin-left: 0;
  background-color: $mag-hi;
  transform: translateX(-50%) scaleX(0);
  transition: transform 240ms $ease-out;

  .tab.on & {
    width: 28px;
    transform: translateX(-50%) scaleX(1);
  }
}

.ico {
  width: 22px;
  height: 22px;
  display: block;
}

.ico.pop {
  @include pop;
}

.lab {
  font-size: 11px;
  letter-spacing: 0.1em;
  line-height: 1;
}
</style>
