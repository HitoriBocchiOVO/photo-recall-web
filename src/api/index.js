import { BASE_URL, SHARE_H5_BASE } from '@/config'
import { normalizeStrength } from '@/utils/filters'

/**
 * 接口层：统一信封解析 + 设备令牌。
 *
 * 后端约定：HTTP 恒 200，成败只看 code（见 03-API §7）。
 */

const TOKEN_KEY = 'pr_token'
const DEVICE_KEY = 'pr_device'

export function getToken() {
  return uni.getStorageSync(TOKEN_KEY) || ''
}

function setToken(t) {
  uni.setStorageSync(TOKEN_KEY, t)
}

/** 清本地令牌（退出登录用）；随后必须调 ensureDevice() 才能拿回匿名会话。 */
export function clearToken() {
  uni.removeStorageSync(TOKEN_KEY)
}

function deviceId() {
  let id = uni.getStorageSync(DEVICE_KEY)
  if (!id) {
    id = 'dev-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
    uni.setStorageSync(DEVICE_KEY, id)
  }
  return id
}

/** 通用请求；code!==0 一律 reject，调用方只处理业务成功路径。 */
export function request(path, { method = 'GET', data = null } = {}) {
  return new Promise((resolve, reject) => {
    const token = getToken()
    uni.request({
      url: BASE_URL + path,
      method,
      data,
      header: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      success(res) {
        const body = res.data || {}
        if (body.code === 0) {
          resolve(body.data)
        } else {
          reject(new Error(body.msg || '错误码 ' + body.code))
        }
      },
      fail(err) {
        reject(new Error('网络异常：' + (err.errMsg || '无法连接后端')))
      }
    })
  })
}

/** 设备注册（幂等）：同一 deviceId 永远拿到同一 userId。 */
let registering = null
export function ensureDevice() {
  const token = getToken()
  if (token) return Promise.resolve(token)
  if (registering) return registering
  registering = request('/api/device/register', {
    method: 'POST',
    data: { deviceId: deviceId() }
  })
    .then((data) => {
      setToken(data.token)
      return data.token
    })
    .finally(() => {
      registering = null
    })
  return registering
}

/** 带令牌的请求（自动补注册）。 */
export async function authed(path, opts) {
  await ensureDevice()
  return request(path, opts)
}

/**
 * 强度字段的 formData 口径（照 filterVersion 的既有写法）：
 * 没选滤镜时一律传空串（后端忽略该字段），选了就传归一后的 0..100（缺省 100）。
 * 注意 0 是合法强度，不能写成 `filterStrength || ''`。
 */
function formStrength(filterId, filterStrength) {
  if (!filterId) return ''
  return normalizeStrength(filterStrength)
}

/** 单张缩略图直传（multipart）。
 *  冲印风格：filterId / filterVersion / filterStrength 只是随缩略图带过去的一条「配方」，不改上传字节。空 = 原片。 */
export function uploadOne({ filePath, fileHash, pHash, shotDay, width, height, city, devModel, filterId, filterVersion, filterStrength }) {
  return new Promise((resolve, reject) => {
    uni.uploadFile({
      url: BASE_URL + '/api/upload/one',
      filePath,
      name: 'file',
      formData: {
        fileHash,
        pHash,
        shotDay,
        width: width || 0,
        height: height || 0,
        city: city || '',
        devModel: devModel || '',
        filterId: filterId || '',
        filterVersion: filterId ? (filterVersion === null || filterVersion === undefined ? '' : filterVersion) : '',
        filterStrength: formStrength(filterId, filterStrength)
      },
      header: { Authorization: 'Bearer ' + getToken() },
      success(res) {
        let body = {}
        try {
          body = JSON.parse(res.data)
        } catch (e) {
          reject(new Error('上传返回不是 JSON'))
          return
        }
        if (body.code === 0) resolve(body.data)
        else reject(new Error(body.msg || '上传失败'))
      },
      fail(err) {
        reject(new Error('上传失败：' + (err.errMsg || '')))
      }
    })
  })
}

/** App 端导入：上传已压缩的缩略图，服务端算哈希/去重/落库（返回 {verdict, photoId, dupPhotoId, thumbSize}）。 */
export function uploadAppImport({ filePath, shotDay, width, height, city, devModel, locErr, filterId, filterVersion, filterStrength }) {
  return new Promise((resolve, reject) => {
    uni.uploadFile({
      url: BASE_URL + '/api/import/app-upload',
      filePath,
      name: 'file',
      formData: {
        shotDay,
        width: width || 0,
        height: height || 0,
        city: city || '',
        devModel: devModel || '',
        locErr: locErr || '',
        filterId: filterId || '',
        filterVersion: filterId ? (filterVersion === null || filterVersion === undefined ? '' : filterVersion) : '',
        filterStrength: formStrength(filterId, filterStrength)
      },
      header: { Authorization: 'Bearer ' + getToken() },
      success(res) {
        let body = {}
        try {
          body = JSON.parse(res.data)
        } catch (e) {
          reject(new Error('上传返回不是 JSON'))
          return
        }
        if (body.code === 0) resolve(body.data)
        else reject(new Error(body.msg || '导入失败'))
      },
      fail(err) {
        reject(new Error('上传失败：' + (err.errMsg || '')))
      }
    })
  })
}

/** 缩略图地址：<image src> 带不了请求头，所以令牌走 ?t=。 */
export function thumbUrl(photoId) {
  return `${BASE_URL}/api/photo/${photoId}/thumb?t=${encodeURIComponent(getToken())}`
}

/* ---------------- 账号（见 SPEC · 用户账号体系 §1 契约） ---------------- */

/** 注册：把当前匿名用户就地升级成账号（需要当前令牌 → 先 ensureDevice 兜底）。成功即换新令牌。 */
export async function registerAccount({ username, password, nickname } = {}) {
  await ensureDevice()
  const data = { username, password }
  if (nickname) data.nickname = nickname
  const res = await request('/api/auth/register', { method: 'POST', data })
  if (res && res.token) setToken(res.token)
  return res
}

/** 登录：账号（用户名或手机号）+ 密码；白名单接口，不需要也不带旧令牌。成功即换新令牌。 */
export async function loginAccount(account, password) {
  const res = await request('/api/auth/login', { method: 'POST', data: { account, password } })
  if (res && res.token) setToken(res.token)
  return res
}

/** 登出：吊销当前令牌 → 清本地令牌 → 建一个新匿名会话（新 userId，账号数据仍在服务端）。 */
export async function logoutAccount() {
  // 本地本来就没有令牌（例如令牌早已被清掉）：没什么可吊销的，直接拿一个匿名会话即可。
  // 否则 authed() 会先 ensureDevice() 注册匿名 A → 吊销 A → 再 ensureDevice() 注册匿名 B，多出一条孤儿匿名行。
  if (!getToken()) {
    await ensureDevice()
    return
  }
  await authed('/api/auth/logout', { method: 'POST' }).catch(() => {})
  clearToken()
  await ensureDevice()
}

/** 修改密码：成功后后端返回新令牌（旧令牌全部失效），这里替换本地令牌。 */
export async function changePassword(oldPassword, newPassword) {
  const res = await authed('/api/auth/password', { method: 'POST', data: { oldPassword, newPassword } })
  if (res && res.token) setToken(res.token)
  return res
}

/** 上传头像（multipart，字段名 file）→ { avatarUrl }。 */
export async function uploadAvatar(filePath) {
  await ensureDevice()
  return new Promise((resolve, reject) => {
    uni.uploadFile({
      url: BASE_URL + '/api/user/avatar',
      filePath,
      name: 'file',
      header: { Authorization: 'Bearer ' + getToken() },
      success(res) {
        let body = {}
        try {
          body = JSON.parse(res.data)
        } catch (e) {
          reject(new Error('上传返回不是 JSON'))
          return
        }
        if (body.code === 0) resolve(body.data)
        else reject(new Error(body.msg || '上传失败'))
      },
      fail(err) {
        reject(new Error('上传失败：' + (err.errMsg || '')))
      }
    })
  })
}

/** 头像地址：<image src> 带不了请求头，令牌走 ?t=（avatarUrl 形如 /api/user/avatar?v=xxxxxxxx）。 */
export function avatarSrc(avatarUrl) {
  if (!avatarUrl) return ''
  return BASE_URL + avatarUrl + '&t=' + encodeURIComponent(getToken())
}

/* ---------------- 具体接口 ---------------- */

export const api = {
  importCheck: (items) => authed('/api/import/check', { method: 'POST', data: { items } }),
  timeline: (cursor, size = 30) =>
    authed(`/api/timeline?size=${size}` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '')),
  years: () => authed('/api/timeline/years'),
  /** 按地点回顾：地点列表（按导入时定位到的省市 `pr_photo.city` 归类，未知桶 key 固定 `__unknown__`）。 */
  placeList: () => authed('/api/place/list'),
  /** 某地点的照片：游标分页，返回结构与 /api/timeline 同构（{ items, nextCursor, hasMore }）。 */
  placePhotos: (key, cursor, size = 30) =>
    authed(`/api/place/photos?size=${size}&key=${encodeURIComponent(key)}` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '')),
  /**
   * 年度印样 · 有照片的年份（倒序，只含 count>0 的年份）→ `{ years: [{ year, count }] }`。
   * 用户零照片 → `{ years: [] }`（页面对它走空态，不去调 /api/yearbook）。
   */
  yearbookYears: () => yearbookYears(),
  /**
   * 年度印样 · 某一年的数据 → YearbookResp（months 恒 12 项 / cities 可为 [] / topFilter 可能省略）。
   * year 传 null/undefined 时后端自己取「最近有数据的年份」。
   */
  yearbook: (year) => yearbook(year),
  memoryToday: () => authed('/api/memory/today'),
  /** 首页 onShow 调一次（fire-and-forget）：刷新 pr_user.last_open，给「那年今日」预计算筛活跃用户用。 */
  heartbeat: () => authed('/api/device/heartbeat', { method: 'POST' }),
  /** 「那年今日」弹窗占位：服务端 Redis 每日一次原子占用，返回 { show, yearsAgo, city, count }。 */
  claimRecallPopup: () => authed('/api/memory/popup/claim', { method: 'POST' }),
  /** 定位坐标（gcj02）→ 省/市短名（「广东·广州」/「上海」），失败 data 为空串。 */
  geoRegeo: (lat, lng) => authed(`/api/geo/regeo?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`),
  /** 兜底：定位拿不到时按出口 IP 猜省市（服务端高德 IP 定位）。 */
  geoIp: () => authed('/api/geo/ip-place'),
  /** 删除一张照片（后端物理删 + 清哈希桶，删完不可恢复）。 */
  deletePhoto: (id) => authed(`/api/photo/${id}`, { method: 'DELETE' }),
  /**
   * 单张改 / 取消冲印风格：原片传 filterId=''（后端把三列写 NULL）。不改缩略图字节。
   * filterStrength：选了滤镜时给 0..100（缺省 100），原片时给 null（后端忽略）。
   * 注意 0 是合法强度 —— 不能写成 `filterStrength || 100`。
   */
  setPhotoFilter: (id, filterId, filterVersion, filterStrength) =>
    authed(`/api/photo/${id}/filter`, {
      method: 'PUT',
      data: {
        filterId: filterId || '',
        filterVersion: filterId ? filterVersion : null,
        filterStrength: filterId ? formStrength(filterId, filterStrength) : null
      }
    }),

  /* ---- 账号 / 资料（UserView：{ id, registered, username?, nickname?, phone?, phoneVerified?, avatarUrl? }） ---- */
  me: () => authed('/api/user/me'),
  updateProfile: (nickname) => authed('/api/user/profile', { method: 'PUT', data: { nickname } }),
  bindPhone: (phone) => authed('/api/user/bind-phone', { method: 'POST', data: { phone } }),

  /* ---- 家庭共享（家庭组 / 共享相册；契约见 SPEC · 家庭共享相册 §1） ---- */

  /** 我的家庭：未加入 → { inFamily:false }；已加入 → FamilyInfo（familyId/name/role/inviteCode/memberCount/members）。 */
  familyMe: () => authed('/api/family/me'),
  /** 创建家庭（自己变 OWNER，自动生成 8 位邀请码）→ FamilyInfo。 */
  familyCreate: () => authed('/api/family/create', { method: 'POST' }),
  /** 邀请码加入（后端去空白转大写再匹配）→ FamilyInfo。 */
  familyJoin: (code) => authed('/api/family/join', { method: 'POST', data: { code } }),
  /** VIEWER = 退出家庭；OWNER 调它 = 解散家庭 → { inFamily:false }。 */
  familyLeave: () => authed('/api/family/leave', { method: 'POST' }),
  /** 重新生成邀请码（仅 OWNER，旧码立即失效）→ { inviteCode }。 */
  familyRotateInvite: () => authed('/api/family/invite/rotate', { method: 'POST' }),
  /** 移除成员（仅 OWNER，不能移除自己）→ data 可空。 */
  familyRemoveMember: (userId) => authed('/api/family/member/remove', { method: 'POST', data: { userId } }),

  /** 本家庭的共享相册列表（id DESC）→ { albums: [AlbumSummary] }。 */
  albumList: () => authed('/api/album/list'),
  /** 新建共享相册（name trim 后 1–20 字，同家庭不可重名）→ AlbumSummary。 */
  albumCreate: (name) => authed('/api/album', { method: 'POST', data: { name } }),
  /** 删除共享相册（仅相册创建者或家庭 OWNER；只删相册，不删照片）→ data 可空。 */
  albumDelete: (id) => authed(`/api/album/${id}`, { method: 'DELETE' }),
  /** 往相册里加自己的照片（≤200，已在的跳过）→ { added, skipped }。 */
  albumAddPhotos: (id, photoIds) =>
    authed(`/api/album/${id}/photos`, { method: 'POST', data: { photoIds } }),
  /** 从相册移除一张（只删关联不删原图）→ data 可空。 */
  albumRemovePhoto: (id, photoId) => authed(`/api/album/${id}/photos/${photoId}`, { method: 'DELETE' }),
  /** 相册时间线（游标分页，结构与 /api/timeline 同构，items 多带 ownerId/ownerName）。 */
  albumTimeline: (id, cursor, size = 30) =>
    authed(
      `/api/album/${id}/timeline?size=${size}` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '')
    )
}

/* ---------------- 分享卡片 + 只读链接（§一 契约） ---------------- */

/**
 * 创建（或复用）一张照片的分享 → `{ key, expiresAt, caption? }`。
 * 同一张照片已有有效分享时后端复用同一条（key 不变、expire_at 不变）并更新 caption。
 * caption：trim 后空串 → 传 null（卡片/只读页不显示文案行）；后端按码点 ≤20 校验。
 */
export function shareCreate(photoId, caption) {
  const c = typeof caption === 'string' ? caption.trim() : ''
  return authed('/api/share', { method: 'POST', data: { photoId, caption: c || null } })
}

/** 我的分享列表 → `{ items: [{ key, photoId, day, city?, caption?, thumbUrl, createdAt, expiresAt, active, viewCount }] }`。 */
export function shareMine() {
  return authed('/api/share/mine')
}

/** 撤销分享（仅创建者）→ revoked=1；重复撤销幂等成功。 */
export function shareRevoke(key) {
  return authed(`/api/share/${encodeURIComponent(key)}`, { method: 'DELETE' })
}

/**
 * 公开只读 meta（**不带令牌**：`/api/pub/share/**` 是公开白名单，只读页也不建匿名用户）。
 * 每调用一次后端 view_count +1 —— 页面只在真正打开时调一次（重试按钮除外）。
 * 失效（不存在 / 已撤销 / 已过期）→ reject，msg「这个分享已失效」。
 */
export function sharePublicGet(key) {
  return new Promise((resolve, reject) => {
    uni.request({
      url: BASE_URL + '/api/pub/share/' + encodeURIComponent(key),
      method: 'GET',
      // 故意不写 Authorization：公开页不该带任何身份
      header: { 'Content-Type': 'application/json' },
      success(res) {
        const body = res.data || {}
        if (body.code === 0) resolve(body.data)
        else reject(new Error(body.msg || '错误码 ' + body.code))
      },
      fail(err) {
        reject(new Error('网络异常：' + (err.errMsg || '无法连接后端')))
      }
    })
  })
}

/** 公开只读图的地址（**不带 token**）：失效时后端返回 404，<image> 会走自己的失败兜底。 */
export function sharePublicThumbUrl(key) {
  return `${BASE_URL}/api/pub/share/${encodeURIComponent(key)}/thumb`
}

/** 只读链接：`${SHARE_H5_BASE}/#/pages/share/view?k=<key>`（key 是 16 位 base62，无需转义）。 */
export function shareLinkOf(key) {
  return `${SHARE_H5_BASE}/#/pages/share/view?k=${key}`
}

/* ---------------- 年度印样（§一 契约） ---------------- */

/**
 * 有照片的年份列表（倒序、只含 count>0 的年份）→ `{ years: [{ year, count }] }`。
 * 零照片用户 → `{ years: [] }`（页面据此直接走空态，不再调 yearbook()）。
 */
export async function yearbookYears() {
  return authed('/api/yearbook/years')
}

/**
 * 某一年的年度印样 → YearbookResp
 * `{ year, photoCount, dayCount, cityCount, firstDay?, lastDay?, months[12], cities[], topFilter? }`。
 * year 缺省时不带 query（后端自己取最近有数据的年份）。
 */
export async function yearbook(year) {
  return authed('/api/yearbook' + (year == null ? '' : '?year=' + encodeURIComponent(year)))
}

/**
 * 删除确认 + 执行。三个页面共用，避免三处各写一套 showModal 文案。
 * @param {number} id 照片 id
 * @returns {Promise<boolean>} true=已删除（调用方自行刷新列表）
 */
export function confirmDeletePhoto(id) {
  return new Promise((resolve) => {
    uni.showModal({
      title: '删除这张照片？',
      content: '删除后无法恢复，也不会再出现在时间线里。',
      confirmText: '删除',
      confirmColor: '#FF7A45',
      cancelText: '取消',
      success: async (r) => {
        if (!r.confirm) {
          resolve(false)
          return
        }
        try {
          await api.deletePhoto(id)
          uni.showToast({ title: '已删除', icon: 'none' })
          resolve(true)
        } catch (e) {
          uni.showToast({ title: e.message || '删除失败', icon: 'none' })
          resolve(false)
        }
      },
      fail: () => resolve(false)
    })
  })
}
