// mock 演示的三个身份。真链版这里换成 MetaMask 账户地址，判定权在合约。
// 这些地址只是演示用的假地址，不是私钥、不对应任何真实账户。

export const IDENTITIES = [
  {
    id: 'creator',
    label: '发起人',
    address: '0x1111111111111111111111111111111111111111',
    short: '0x1111…1111',
    desc: '发起 case、凑钱、点「已送达」',
  },
  {
    id: 'lab1',
    label: '实验室 1',
    address: '0x2222222222222222222222222222222222222222',
    short: '0x2222…2222',
    desc: '可能被抽中，点「已接收」/交报告',
  },
  {
    id: 'lab2',
    label: '实验室 2',
    address: '0x3333333333333333333333333333333333333333',
    short: '0x3333…3333',
    desc: '可能被抽中，点「已接收」/交报告',
  },
]

export const DEFAULT_IDENTITY_ID = 'creator'

export function getIdentity(id) {
  return IDENTITIES.find((item) => item.id === id) || null
}
