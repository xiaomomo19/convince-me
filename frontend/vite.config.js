import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import os from 'node:os'

// 绑到局域网网卡，启动地址用 IP。跳过虚拟网卡和 FlClash 的假地址。
function lanHost() {
  const skipName = /vmware|vethernet|flclash|hyper-v|wsl|virtual|loopback|bluetooth|npcap|tun|tap/i
  const privateIp = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.)/
  const found = []
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    if (skipName.test(name)) continue
    for (const addr of addrs ?? []) {
      const v4 = addr.family === 'IPv4' || addr.family === 4
      if (!v4 || addr.internal || !privateIp.test(addr.address)) continue
      found.push({ name, address: addr.address })
    }
  }
  found.sort((a, b) => {
    const score = (item) =>
      (/wlan|wi-?fi|无线/i.test(item.name) ? 0 : 2) + (item.address.endsWith('.1') ? 1 : 0)
    return score(a) - score(b)
  })
  return found[0]?.address
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: lanHost(),
    port: 5173,
  },
})
