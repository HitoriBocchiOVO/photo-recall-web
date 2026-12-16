/**
 * FLIP 转场工具：给 <pr-viewer> 提供"缩略图在屏幕上的位置"，用于原位放大 / 缩回。
 *
 * <p>为什么不用点击事件的坐标：小程序 / App 端的 tap 事件里没有可靠的
 * TouchEvent.clientX，而 selectorQuery 是 uni-app 三端都有的能力。
 * 拿不到（元素已卸载、查询失败）就返回 null —— viewer 会退化为居中淡入，不会报错。</p>
 */

/** 返回元素中心点与尺寸（视口坐标），取不到返回 null。 */
export function rectOf(selector) {
  return new Promise((resolve) => {
    try {
      const q = uni.createSelectorQuery()
      q.select(selector)
        .boundingClientRect((r) => {
          if (!r) {
            resolve(null)
            return
          }
          resolve({
            cx: r.left + r.width / 2,
            cy: r.top + r.height / 2,
            w: r.width,
            h: r.height
          })
        })
        .exec()
    } catch (e) {
      resolve(null)
    }
  })
}

/** 视口尺寸（px）。 */
export function viewport() {
  const info = uni.getSystemInfoSync()
  return { w: info.windowWidth || 375, h: info.windowHeight || 667 }
}
