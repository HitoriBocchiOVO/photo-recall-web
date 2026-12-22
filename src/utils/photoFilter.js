import { ref } from 'vue'

/**
 * 单张改风格（「风格」入口 + pr-filter-sheet）的共用接线。
 *
 * <p>四个带查看器的页面（首页 / 时间线 / 回忆 / 地点详情）都要做同一件事：
 * 从 `#foot` 的「风格」打开抽屉 → 抽屉里调接口 → 成功后把当前这条照片的风格写回本地，
 * 不整页重拉。四份一模一样的样板抽到这里，各页只提供一个 apply(id, filterId, filterVersion)。</p>
 *
 * @param {(id:number, filterId:string, filterVersion:number|null) => void} apply
 *        把接口成功后的新值写到调用方自己的数据上（当前页数组 + 查看器当前对象）
 */
export function usePhotoFilterSheet(apply) {
  const sheetOn = ref(false)
  const sheetId = ref(0)
  const sheetSrc = ref('')
  const sheetFilterId = ref('')
  const sheetFilterVersion = ref(null)

  /** 打开抽屉：照片 id / 缩略图 src / 当前风格，全部来自当前查看的那条 */
  function openFilterSheet(item) {
    if (!item) return
    sheetId.value = item.id
    sheetSrc.value = item.url || ''
    sheetFilterId.value = item.filterId || ''
    sheetFilterVersion.value = item.filterVersion || null
    sheetOn.value = true
  }

  function closeFilterSheet() {
    sheetOn.value = false
  }

  /** 抽屉 saved 回调：原片（filterId='') 时版本一并清掉，缺省即原片 */
  function onFilterSaved(payload) {
    const id = sheetId.value
    const filterId = payload && payload.filterId ? payload.filterId : ''
    const filterVersion = filterId ? (payload && payload.filterVersion ? payload.filterVersion : null) : null
    apply(id, filterId, filterVersion)
  }

  return {
    sheetOn,
    sheetId,
    sheetSrc,
    sheetFilterId,
    sheetFilterVersion,
    openFilterSheet,
    closeFilterSheet,
    onFilterSaved
  }
}
