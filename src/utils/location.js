import { api } from '@/api'

/**
 * 定位 + 逆地理的超时口径：
 * - H5：浏览器定位（可能弹权限框，最多等 6s）
 * - App：首次会弹系统权限框，用户点「允许」可能要十几秒 → 等 15s；超时就当没地点，不卡导入
 */
// #ifdef H5
const LOCATE_TIMEOUT_MS = 6000
// #endif
// #ifndef H5
const LOCATE_TIMEOUT_MS = 15000
// #endif
const REGEO_TIMEOUT_MS = 6000

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('超时')), ms)
    promise.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      }
    )
  })
}

function pickLatLng(res) {
  const c = res && res.coords ? res.coords : res
  const lat = Number(c && c.latitude)
  const lng = Number(c && c.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    throw new Error('定位返回没有有效经纬度')
  }
  return { latitude: lat, longitude: lng }
}

// 最近一次定位失败原因（只在内存里，用于写进导入请求给服务端日志排查）
let lastErr = ''

/**
 * Android 定位权限要自己主动申请（manifest 里只声明了权限，运行时不会自动弹）。
 */
function ensureAndroidLocationPermission() {
  // #ifndef H5
  return new Promise((resolve) => {
    try {
      if (typeof plus === 'undefined' || !plus.android || !plus.os || plus.os.name !== 'Android') {
        resolve()
        return
      }
      plus.android.requestPermissions(
        ['android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION'],
        () => resolve(),
        () => resolve()
      )
    } catch (e) {
      resolve()
    }
  })
  // #endif
  // #ifdef H5
  return Promise.resolve()
  // #endif
}

/**
 * 拿一次当前经纬度。
 *
 * <p>H5：uni.getLocation 需要 manifest 里再配一套高德 JS SDK（不配就报
 * "map provider not configured"），所以 H5 直接用浏览器 navigator.geolocation
 * （本地开发 localhost / 线上 HTTPS 才允许；拿到的 WGS84 与 GCJ02 差几百米，
 * 只到省市粒度无所谓）。</p>
 * <p>App：先主动申请系统定位权限 → plus.geolocation（provider: system，系统定位，
 * 不依赖高德/腾讯地图 SDK key，坐标用 wgs84，省市粒度基本无偏移）；失败再兜底 uni.getLocation。</p>
 */
function locate() {
  // #ifdef H5
  return new Promise((resolve, reject) => {
    if (!navigator || !navigator.geolocation) {
      reject(new Error('浏览器不支持定位'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      (err) => reject(new Error((err && err.message) || '定位失败')),
      { enableHighAccuracy: false, timeout: LOCATE_TIMEOUT_MS, maximumAge: 600000 }
    )
  })
  // #endif
  // #ifndef H5
  return ensureAndroidLocationPermission().then(
    () =>
      new Promise((resolve, reject) => {
        const ok = (res) => {
          try {
            resolve(pickLatLng(res))
          } catch (e) {
            reject(e)
          }
        }
        const fallback = (err) => {
          uni.getLocation({
            type: 'gcj02',
            success: ok,
            fail: (e2) => {
              const m1 = (err && (err.message || err.errMsg)) || ''
              const m2 = (e2 && e2.errMsg) || '定位失败'
              reject(new Error(m1 ? m1 + ' / ' + m2 : m2))
            }
          })
        }
        try {
          plus.geolocation.getCurrentPosition(ok, fallback, {
            provider: 'system',
            coordsType: 'wgs84',
            geocode: false,
            enableHighAccuracy: true,
            timeout: 12000,
            maximumAge: 600000
          })
        } catch (e) {
          fallback(e)
        }
      })
  )
  // #endif
}

/** 最近一次成功拿到的地点（5 分钟内复用；导入页进入时预热一次，选图后直接用） */
let cached = { label: '', at: 0 }
const PLACE_CACHE_MS = 5 * 60 * 1000

export function lastPlaceError() {
  return lastErr
}

/**
 * 导入时的地点（只到省/市，例如「广东·广州」，直辖市「上海」）。
 *
 * <p>流程：拿当前经纬度（gcj02）→ 后端 /api/geo/regeo 用高德逆地理换省市；
 * 定位拿不到时再兜底后端 /api/geo/ip-place（按出口 IP 猜省市）。
 * 任何一步失败（用户拒绝授权 / 浏览器不支持 / 无网络 / 后端没配 key / 超时）都返回 ''，
 * 不弹错、不中断导入 —— 时间线会显示「未知地点」。</p>
 */
export async function currentPlace(force = false) {
  if (!force && cached.label && Date.now() - cached.at < PLACE_CACHE_MS) {
    return cached.label
  }
  try {
    const pos = await withTimeout(locate(), LOCATE_TIMEOUT_MS)
    const r = await withTimeout(api.geoRegeo(pos.latitude, pos.longitude), REGEO_TIMEOUT_MS)
    const label = (r && r.label) || ''
    if (label) {
      lastErr = ''
      cached = { label, at: Date.now() }
      return label
    }
    lastErr = '逆地理解析为空'
  } catch (e) {
    lastErr = '定位: ' + (e.message || '失败')
  }
  // 兜底：按出口 IP 猜省市（服务端用高德 IP 定位）
  try {
    const r2 = await withTimeout(api.geoIp(), REGEO_TIMEOUT_MS)
    const label2 = (r2 && r2.label) || ''
    if (label2) {
      cached = { label: label2, at: Date.now() }
      lastErr = lastErr + ' / IP 兜底命中: ' + label2
      return label2
    }
    lastErr = lastErr + ' / IP 兜底为空'
  } catch (e2) {
    lastErr = lastErr + ' / IP 兜底失败: ' + (e2.message || '')
  }
  console.warn('地点没拿到：' + lastErr)
  return ''
}
