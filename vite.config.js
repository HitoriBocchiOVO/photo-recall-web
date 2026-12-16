import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

// H5 开发端口固定 5180：5177 留给静态原型，避免两个都开着时搞混
// 部署 H5 到子路径时用 VITE_BASE=/photo-recall-h5/ 构建（App 打包不设，默认 '/'）
export default defineConfig({
  plugins: [uni()],
  base: process.env.VITE_BASE || '/',
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: true
  }
})
