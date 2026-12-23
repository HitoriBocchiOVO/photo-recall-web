/**
 * 客户端配置。
 * - 打包（App / H5 生产）：走公网服务器 http://8.134.237.52/photo-recall
 *   （Caddy 80 端口把 /photo-recall/* 反代到后端 127.0.0.1:8097）
 * - 本地 H5 开发（npm run dev:h5）：NODE_ENV=development，走本机 http://127.0.0.1:8096
 *
 * 注意：这里故意不用 import.meta.env —— uni-app 的 App 打包会把 import.meta 的表达式
 * 改写成依赖 document.baseURI 的代码，在 App 的 service 层（无 document）会直接抛错断整包。
 */
let base = 'http://8.134.237.52/photo-recall'
// #ifdef H5
if (process.env.NODE_ENV !== 'production') {
  base = 'http://127.0.0.1:8096'
}
// #endif

export const BASE_URL = base

/**
 * 公开只读分享页（pages/share/view）的 H5 地址前缀 —— 只用来拼「复制链接」那条 URL：
 * `${SHARE_H5_BASE}/#/pages/share/view?k=<key>`。
 * - 生产：公网 H5 包所在的子路径 http://8.134.237.52/photo-recall-h5
 * - 本地 H5 开发（NODE_ENV !== 'production'）：vite 开发服务器 http://127.0.0.1:5180
 * 写法照 BASE_URL：同样不用 import.meta（App 的 service 层没有 document，会炸整包）。
 */
let shareBase = 'http://8.134.237.52/photo-recall-h5'
// #ifdef H5
if (process.env.NODE_ENV !== 'production') {
  shareBase = 'http://127.0.0.1:5180'
}
// #endif

export const SHARE_H5_BASE = shareBase

/** 缩略图长边上限，与设计约束一致（只存缩略图，不存原图）。 */
export const THUMB_MAX_EDGE = 1080

/** JPEG 质量：q80 是 150KB/张 与观感的平衡点（成本账见 02-ARCHITECTURE §5）。 */
export const THUMB_QUALITY = 0.8
