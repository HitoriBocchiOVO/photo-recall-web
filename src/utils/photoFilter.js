import { ref } from 'vue'
import { normalizeStrength } from '@/utils/filters'

/**
 * 单张改风格（「风格」入口 + pr-filter-sheet）的共用接线。
 *
 * <p>四个带查看器的页面（首页 / 时间线 / 回忆 / 地点详情）都要做同一件事：
 * 从 `#foot` 的「风格」打开抽屉 → 抽屉里调接口 → 成功后把当前这条照片的风格写回本地，
 * 不整页重拉。四份一模一样的样板抽到这里，各页只提供一个 apply(id, filterId, filterVersion, filterStrength)。</p>
 *
 * <p>草稿预览（2026-12-22 晚第 2 批）：抽屉里拖强度滑块 / 切预设时，抽屉会 emit('preview', css)，
 * 这里存进 sheetPreviewCss，页面把 <pr-viewer :filter> 换成它 —— 上方大图就按草稿实时变。
 * 约定：<b>null = 还没预览过（用 viewerCss）；'' = 草稿就是原片（视觉上是原片）</b>。</p>
 *
 * @param {(id:number, filterId:string, filterVersion:number|null, filterStrength:number|null) => void} apply
 *        把接口成功后的新值写到调用方自己的数据上（当前页数组 + 查看器当前对象）
 */
export function usePhotoFilterSheet(apply) {
  const sheetOn = ref(false)
  const sheetId = ref(0)
  const sheetSrc = ref('')
  const sheetFilterId = ref('')
  const sheetFilterVersion = ref(null)
  const sheetFilterStrength = ref(100)
  /** 抽屉里的草稿 css：null = 未预览（回落到 viewerCss）；'' = 草稿为原片 */
  const sheetPreviewCss = ref(null)

  /** 打开抽屉：照片 id / 缩略图 src / 当前风格（含强度），全部来自当前查看的那条 */
  function openFilterSheet(item) {
    if (!item) return
    sheetId.value = item.id
    sheetSrc.value = item.url || ''
    sheetFilterId.value = item.filterId || ''
    sheetFilterVersion.value = item.filterVersion || null
    sheetFilterStrength.value = normalizeStrength(item.filterStrength)
    sheetPreviewCss.value = null
    sheetOn.value = true
  }

  function closeFilterSheet() {
    sheetOn.value = false
    // 关闭/取消：预览回滚，大图恢复 viewerCss（既有语义）
    sheetPreviewCss.value = null
  }

  /** 抽屉草稿变化（拖滑块 / 切预设）：css 可能就是 ''（原片 / 强度 0） */
  function onFilterPreview(css) {
    sheetPreviewCss.value = typeof css === 'string' ? css : ''
  }

  /** 抽屉 saved 回调：原片（filterId='') 时版本与强度一并清掉，缺省即原片 */
  function onFilterSaved(payload) {
    const id = sheetId.value
    const filterId = payload && payload.filterId ? payload.filterId : ''
    const filterVersion = filterId ? (payload && payload.filterVersion ? payload.filterVersion : null) : null
    const filterStrength = filterId ? normalizeStrength(payload && payload.filterStrength) : null
    apply(id, filterId, filterVersion, filterStrength)
  }

  return {
    sheetOn,
    sheetId,
    sheetSrc,
    sheetFilterId,
    sheetFilterVersion,
    sheetFilterStrength,
    sheetPreviewCss,
    openFilterSheet,
    closeFilterSheet,
    onFilterPreview,
    onFilterSaved
  }
}
