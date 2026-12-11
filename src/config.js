/**
 * 客户端配置。H5 开发直连本机后端；打成 App 时改成局域网 IP / 服务器地址
 * （App 端 localhost 指手机自己，见技能 uniapp-mobile-app-dev）。
 */
export const BASE_URL = 'http://127.0.0.1:8096'

/** 缩略图长边上限，与设计约束一致（只存缩略图，不存原图）。 */
export const THUMB_MAX_EDGE = 1080

/** JPEG 质量：q80 是 150KB/张 与观感的平衡点（成本账见 02-ARCHITECTURE §5）。 */
export const THUMB_QUALITY = 0.8
