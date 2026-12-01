// 网页读不到钱包里的账户昵称。能读到的是注入钱包自己的名字（MetaMask、Rabby）。
// EIP-6963 按已授权账户匹配；对不上时再用旧的标志位，并且把 isMetaMask 放在最后，
// 因为别的钱包也会带上这个标志。

const FLAGS = [
  ['isRabby', 'Rabby'],
  ['isOkxWallet', 'OKX Wallet'],
  ['isOKExWallet', 'OKX Wallet'],
  ['isCoinbaseWallet', 'Coinbase Wallet'],
  ['isBraveWallet', 'Brave Wallet'],
  ['isTrust', 'Trust Wallet'],
  ['isTrustWallet', 'Trust Wallet'],
  ['isTokenPocket', 'TokenPocket'],
  ['isBitKeep', 'Bitget Wallet'],
  ['isPhantom', 'Phantom'],
  ['isMetaMask', 'MetaMask'],
]

function flagName(provider) {
  if (!provider) return null
  const hit = FLAGS.find(([flag]) => provider[flag])
  return hit ? hit[1] : null
}

async function holdsAccount(provider, address) {
  try {
    const accounts = await provider.request({ method: 'eth_accounts' })
    const target = String(address).toLowerCase()
    return Array.isArray(accounts) && accounts.some((item) => String(item).toLowerCase() === target)
  } catch {
    return false
  }
}

export function subscribeWalletName(address, onName) {
  if (typeof window === 'undefined' || !address) {
    onName(null)
    return () => {}
  }

  let stopped = false
  let ticket = 0
  const announced = []

  const publish = async () => {
    const mine = ++ticket
    let name = null
    for (const detail of announced) {
      if (await holdsAccount(detail.provider, address)) {
        name = detail.info.name
        break
      }
    }
    if (!name && announced.length === 1) name = announced[0].info.name
    if (!name) name = flagName(window.ethereum)
    if (!stopped && mine === ticket) onName(name || null)
  }

  const onAnnounce = (event) => {
    const detail = event.detail
    if (!detail?.info?.name || !detail.provider) return
    if (announced.some((item) => item.info.uuid === detail.info.uuid)) return
    announced.push(detail)
    publish()
  }

  window.addEventListener('eip6963:announceProvider', onAnnounce)
  window.dispatchEvent(new Event('eip6963:requestProvider'))
  publish()

  return () => {
    stopped = true
    window.removeEventListener('eip6963:announceProvider', onAnnounce)
  }
}
