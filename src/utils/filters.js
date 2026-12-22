/**
 * 冲印风格滤镜：单一事实源。
 *
 * <p>css 同时用于「展示」（style.filter）与「导出烘焙」（canvas ctx.filter）——
 * 不允许为展示和导出各写一套算法（SPEC §0.2）。</p>
 *
 * <p><b>定稿即冻结</b>：每个 (id, version) 的 css 永久冻结（定稿日期 2026-12-22）。
 * 改效果只能新增 version 或新 id，旧条目不许改 —— 否则库里存的 filterVersion
 * 会指向一份已经变化的配方，同一条记录在两端出不了同一张图。</p>
 *
 * <p>「原片」不是第四个预设，是「不选滤镜」：库里两列 NULL，接口字段省略，
 * 前端缺省一律按原片处理。</p>
 *
 * <p><b>强度</b>（2026-12-22 晚第 2 批）：同一个 (id, version) 的 css 是 100% 的满分链；
 * 0..100 的 filterStrength 把它按 §0.2 的规则插值到原片（identity）。
 * 插值只在 filterCss 里实现一条 —— 展示与将来的导出烘焙共用这一条字符串。</p>
 */
export const FILTERS = [
  /* ---- v1（冻结：库里存量数据继续按 v1 渲染，不迁移） ---- */
  { id: 'vintage', version: 1, name: '旧相纸·暖棕', css: 'sepia(0.55) saturate(0.9) contrast(0.92) brightness(1.04)' },
  { id: 'vintage', version: 2, name: '旧相纸·暖棕', css: 'sepia(0.28) saturate(0.95) contrast(0.97) brightness(1.02)' },
  { id: 'cool',    version: 1, name: '冷青·冰片',   css: 'contrast(1.05) brightness(1.03) sepia(0.18) hue-rotate(165deg) saturate(1.25)' },
  { id: 'cool',    version: 2, name: '冷青·冰片',   css: 'sepia(0.85) hue-rotate(172deg) saturate(0.55) contrast(1.04) brightness(1.04)' },
  { id: 'silver',  version: 1, name: '银盐·墨影',   css: 'grayscale(1) contrast(1.32) brightness(0.97)' },
  { id: 'silver',  version: 2, name: '银盐·墨影',   css: 'grayscale(1) contrast(1.12) brightness(1.02)' }
]

/** 原片 = 不选滤镜。它不是预设，只是选项条里的第一格。 */
export const ORIGIN_FILTER = { id: '', version: null, name: '原片', css: '' }

/**
 * 选项条（原片 + 3 个预设）—— 导入页「本批风格」与风格抽屉共用同一份顺序与命名。
 *
 * <p>每个 id 只展示<b>最高 version</b>（历史版本不露脸）：同一条记录在抽屉里只该有一个格子，
 * 否则选 v2 时 v1 那格也会亮（老代码靠 isPicked 比 version 兜住了这个，选项表更该只有一版）。</p>
 * @returns {Array<{id: string, version: number|null, name: string, css: string}>}
 */
export function filterOptions() {
  const top = new Map()
  for (const f of FILTERS) {
    const cur = top.get(f.id)
    if (!cur || f.version > cur.version) top.set(f.id, f)
  }
  // Map 的迭代顺序 = FILTERS 里的首次出现顺序：vintage / cool / silver
  return [ORIGIN_FILTER, ...Array.from(top.values())]
}

/**
 * 强度归一成整数 0..100；缺省 / 非数字 / 越界一律按 100（SPEC §0.2）。
 * 注意 <b>0 是合法强度</b>（= 原片观感，但库里保留所选滤镜）—— 别写成 `v || 100`。
 * 空白串（'' / '  '）按「未传」处理 → 100：别让 Number('  ') === 0 把它当成强度 0。
 * @param {number|string|null|undefined} strength
 * @returns {number} 0..100 的整数
 */
export function normalizeStrength(strength) {
  if (typeof strength === 'string' && strength.trim() === '') return 100
  if (strength === null || strength === undefined) return 100
  const n = Number(strength)
  if (!Number.isFinite(n) || n < 0 || n > 100) return 100
  return Math.round(n)
}

/** 最多 3 位小数并去尾随 0（1.23456 → '1.235'，0.5 → '0.5'，1 → '1'） */
function num3(x) {
  const n = Math.round(x * 1000) / 1000
  return String(n)
}

/** 从 '0.55' / '165deg' 这样的参数里劈出数字与单位 */
function splitArg(raw) {
  const s = String(raw == null ? '' : raw).trim()
  const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(s)
  if (!m) return { val: NaN, unit: '' }
  return { val: parseFloat(m[0]), unit: s.slice(m[0].length) }
}

/**
 * 按 t（0..1）把满分 css 链插值到原片。
 *
 *  - grayscale / sepia：identity = 0 → a*t
 *  - saturate / contrast / brightness：identity = 1 → 1 + (a-1)*t
 *  - hue-rotate：identity = 0deg → d*t
 * 顺序不变；不认识的函数原样保留。
 */
function scaleCss(css, t) {
  return css.replace(/([a-zA-Z-]+)\(([^)]*)\)/g, (whole, fn, argStr) => {
    const name = String(fn).toLowerCase()
    const { val, unit } = splitArg(String(argStr).split(/\s+/)[0])
    if (!Number.isFinite(val)) return whole
    let v
    switch (name) {
      case 'grayscale':
      case 'sepia':
      case 'hue-rotate':
        v = val * t
        break
      case 'saturate':
      case 'contrast':
      case 'brightness':
        v = 1 + (val - 1) * t
        break
      default:
        return whole
    }
    if (name === 'hue-rotate') return `${name}(${num3(v)}${unit || 'deg'})`
    return `${name}(${num3(v)}${unit})`
  })
}

/**
 * 取某个 (id, version) 在某个强度下的 css。
 * @param {string} filterId
 * @param {number|string|null} filterVersion
 * @param {number|string|null} [filterStrength] 0..100；缺省 / 非法 = 100
 * @returns {string} 命中返回 css；未知 / 版本对不上 / 字段省略（= 原片）/ 强度 0 返回 ''。
 *                   绝不抛错 —— 展示位一旦抛错，整页照片都出不来。
 */
export function filterCss(filterId, filterVersion, filterStrength) {
  try {
    if (!filterId || typeof filterId !== 'string') return ''
    const v = Number(filterVersion)
    if (!Number.isFinite(v) || v <= 0) return ''
    const hit = FILTERS.find((f) => f.id === filterId && f.version === v)
    if (!hit) return ''
    const t = normalizeStrength(filterStrength) / 100
    // 满分：直接给原 css 字符串，避免浮点尾差（SPEC §0.1）
    if (t >= 1) return hit.css
    // 0% = 视觉等于原片（库里仍保留所选滤镜，只是强度 0）
    if (t <= 0) return ''
    return scaleCss(hit.css, t)
  } catch (e) {
    return ''
  }
}

/**
 * 展示名。未知 / 空 → '原片'。
 * @param {string} filterId
 * @returns {string}
 */
export function filterName(filterId) {
  try {
    if (!filterId || typeof filterId !== 'string') return ORIGIN_FILTER.name
    const hit = FILTERS.find((f) => f.id === filterId)
    return hit ? hit.name : ORIGIN_FILTER.name
  } catch (e) {
    return ORIGIN_FILTER.name
  }
}
