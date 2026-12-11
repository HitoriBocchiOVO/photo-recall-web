import { defineConfig } from 'vite'
import uni from '@dcloudio/vite-plugin-uni'

// H5 开发端口固定 5180：5177 留给静态原型，避免两个都开着时搞混
export default defineConfig({
  plugins: [uni()],
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: true
  }
})
