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
 */
export const FILTERS = [
  { id: 'vintage', version: 1, name: '旧相纸·暖棕', css: 'sepia(0.55) saturate(0.9) contrast(0.92) brightness(1.04)' },
  { id: 'cool',    version: 1, name: '冷青·冰片',   css: 'contrast(1.05) brightness(1.03) sepia(0.18) hue-rotate(165deg) saturate(1.25)' },
  { id: 'silver',  version: 1, name: '银盐·墨影',   css: 'grayscale(1) contrast(1.32) brightness(0.97)' }
]

/** 原片 = 不选滤镜。它不是预设，只是选项条里的第一格。 */
export const ORIGIN_FILTER = { id: '', version: null, name: '原片', css: '' }

/**
 * 选项条（原片 + 3 个预设）—— 导入页「本批风格」与风格抽屉共用同一份顺序与命名。
 * @returns {Array<{id: string, version: number|null, name: string, css: string}>}
 */
export function filterOptions() {
  return [ORIGIN_FILTER, ...FILTERS]
}

/**
 * 取某个 (id, version) 的 css。
 * @param {string} filterId
 * @param {number|string|null} filterVersion
 * @returns {string} 命中返回 css；未知 / 版本对不上 / 字段省略（= 原片）返回 ''。
 *                   绝不抛错 —— 展示位一旦抛错，整页照片都出不来。
 */
export function filterCss(filterId, filterVersion) {
  try {
    if (!filterId || typeof filterId !== 'string') return ''
    const v = Number(filterVersion)
    if (!Number.isFinite(v) || v <= 0) return ''
    const hit = FILTERS.find((f) => f.id === filterId && f.version === v)
    return hit ? hit.css : ''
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
