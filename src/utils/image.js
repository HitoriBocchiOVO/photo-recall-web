import { THUMB_MAX_EDGE, THUMB_QUALITY } from '@/config'

/**
 * 图片元数据计算：精确哈希(SHA-256 前 32 位) + 感知哈希(dHash 64bit) + 缩略图。
 *
 * <p>为什么在客户端算：把"判定"放在上传之前，命中的照片一个字节都不上传（见 03-API §2）。
 *
 * <p>算法必须与后端/脚本一致：dHash = 9×8 灰度，逐行比较左右相邻像素。
 * 实测 aHash 会把两张完全不同的照片判成重复（汉明距离 3），dHash 在同一批样本上是 31~35，
 * 同图重压缩是 1 —— 这就是选 dHash 的原因（见决策 D-005）。
 *
 * <p>当前实现用 H5 的 canvas/crypto；App 端（uni-app 原生）需要换 uni.createCanvasContext，
 * 属阶段 1 任务 1-3 的一部分。</p>
 */

function hex(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i++) {
    s += bytes[i].toString(16).padStart(2, '0')
  }
  return s
}

async function sha256Prefix32(blob) {
  const buf = await blob.arrayBuffer()
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buf)
    return hex(new Uint8Array(digest)).slice(0, 32)
  }
  // 兜底（非安全上下文）：FNV-1a，只保证"同文件同值"，不保证抗碰撞
  const bytes = new Uint8Array(buf)
  let h = 0x811c9dc5
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i]
    h = (h * 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0').repeat(4)
}

function loadBitmap(blob) {
  return new Promise((resolve, reject) => {
    if (typeof createImageBitmap === 'function') {
      createImageBitmap(blob).then(resolve).catch(reject)
      return
    }
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = (e) => {
      URL.revokeObjectURL(url)
      reject(new Error('图片解码失败'))
    }
    img.src = url
  })
}

function canvasOf(w, h) {
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null
  if (!c) throw new Error('当前环境没有 canvas（App 端需改用 uni canvas）')
  c.width = w
  c.height = h
  return c
}

/** 生成缩略图（长边 1080、JPEG q80）→ Blob。 */
function toThumbBlob(bitmap, width, height) {
  const scale = Math.min(1, THUMB_MAX_EDGE / Math.max(width, height))
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  const c = canvasOf(w, h)
  const ctx = c.getContext('2d')
  ctx.drawImage(bitmap, 0, 0, w, h)
  return new Promise((resolve, reject) => {
    c.toBlob(
      (blob) => (blob ? resolve({ blob, width: w, height: h }) : reject(new Error('缩略图编码失败'))),
      'image/jpeg',
      THUMB_QUALITY
    )
  })
}

/**
 * 感知哈希：整数盒平均网格（8 行 × 9 列）+ 相邻列比较 → 16 位十六进制。
 *
 * <p><b>为什么两步都要自己算，不能用 resize/全局均值</b>（都是实测踩出来的）：
 * <br>① 用 <code>resize(9,8)</code> 再做 dHash：依赖重采样算法（PIL LANCZOS vs canvas 双线性），
 * 同一张图两端差 20 位，去重直接失效；
 * <br>② 改成盒平均 + 与全局均值比较（aHash）：实现能对上，但偏亮的照片几乎整片都是 1，
 * 两张完全不同的图只差 3 位，同样会误判重复。
 * <br>⇒ 盒平均负责"实现无关"，相邻列比较负责"区分度"，两条同时满足。
 *
 * <p>必须与 scripts/prep_test_images.py 的 box_dhash 逐位等价，改一处就要改另一处。</p>
 */
function boxHash(bitmap) {
  const w = bitmap.width
  const h = bitmap.height
  const c = canvasOf(w, h)
  const ctx = c.getContext('2d')
  ctx.drawImage(bitmap, 0, 0, w, h)
  const d = ctx.getImageData(0, 0, w, h).data

  // 8 行 × 9 列 的灰度网格：每格是矩形区域的整数平均
  const grid = new Array(8)
  for (let ry = 0; ry < 8; ry++) {
    const y0 = Math.floor((ry * h) / 8)
    const y1 = Math.floor(((ry + 1) * h) / 8)
    const row = new Array(9)
    for (let rx = 0; rx < 9; rx++) {
      const x0 = Math.floor((rx * w) / 9)
      const x1 = Math.floor(((rx + 1) * w) / 9)
      let sum = 0
      let n = 0
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4
          // 整数灰度：与 Python 侧 (299r+587g+114b)/1000 完全一致
          sum += d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114
          n++
        }
      }
      row[rx] = n > 0 ? Math.floor(sum / (n * 1000)) : 0
    }
    grid[ry] = row
  }

  // 相邻列比较 → 64 bit
  let out = ''
  for (let ry = 0; ry < 8; ry++) {
    for (let rx = 0; rx < 8; rx += 4) {
      let nibble = 0
      for (let k = 0; k < 4; k++) {
        if (grid[ry][rx + k] > grid[ry][rx + k + 1]) nibble += 8 >> k
      }
      out += nibble.toString(16)
    }
  }
  return out
}

/** 拍摄日：取图片内嵌时间拿不到（H5 File 无 EXIF 解析），先用文件最后修改时间的日期。 */
function shotDayOf(file) {
  const t = (file && file.lastModified) || Date.now()
  const d = new Date(t)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

/**
 * 一张图片 → 判定与上传所需的全部元数据。
 *
 * <p><b>哈希的输入是"缩略图"而不是原图</b>：服务端只存缩略图，若哈希算在原图上，
 * 同一个文件在不同端（原图 vs 缩略图、不同重采样实现）会算出差别很大的值
 * —— 实测同一张图 hamming 差 20 位，去重直接失效。
 * 统一以缩略图为输入后，服务端（阶段 2）可以用同一算法对已存字节重算校验。</p>
 *
 * @param {File|Blob} file
 * @param {string} name 文件名（仅用于展示）
 */
export async function describeImage(file, name) {
  const bitmap = await loadBitmap(file)
  const width = bitmap.width
  const height = bitmap.height

  // 1) 先生成缩略图（长边 1080 / q80）——这是唯一会被上传与存储的东西
  const thumb = await toThumbBlob(bitmap, width, height)

  // 2) 精确哈希与感知哈希都基于缩略图字节/像素
  const fileHash = await sha256Prefix32(thumb.blob)
  const thumbBitmap = await loadBitmap(thumb.blob)
  const pHash = boxHash(thumbBitmap)

  return {
    name,
    fileHash,
    pHash,
    width,
    height,
    shotDay: shotDayOf(file),
    thumbBlob: thumb.blob,
    thumbWidth: thumb.width,
    thumbHeight: thumb.height,
    byteSize: thumb.blob.size
  }
}
