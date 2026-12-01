// 从报告全文里抽出「检测结果」表和「结论」段，供两份报告对照。
// 认的是演示报告那种分栏：项目名、限值、实测、符合/超标。

const RULE = /^[═─=\-]{4,}$/

function parseResultLine(line) {
  const match = line.match(/^(.+?)\s{2,}限值\s+(.+?)\s{2,}实测\s+(.+?)\s{2,}(符合|超标.*)$/)
  if (!match) return null
  const verdict = match[4].trim()
  return {
    name: match[1].trim(),
    limit: match[2].trim(),
    result: match[3].trim(),
    pass: verdict.startsWith('符合'),
    verdict,
  }
}

export function parseReportText(text) {
  if (!text) return { items: [], conclusion: '' }
  const lines = String(text).split(/\r?\n/)
  const items = []
  const conclusionLines = []
  let section = ''
  lines.forEach((raw) => {
    const line = raw.trim()
    if (!line || RULE.test(line)) return
    if (line === '检测结果') {
      section = 'results'
      return
    }
    if (line === '结论') {
      section = 'conclusion'
      return
    }
    if (section === 'conclusion') {
      if (line.startsWith('报告签发') || line.startsWith('注：') || line.startsWith('注:')) {
        section = ''
        return
      }
      conclusionLines.push(line)
      return
    }
    if (section !== 'results') return
    const item = parseResultLine(line)
    if (item) items.push(item)
  })
  return { items, conclusion: conclusionLines.join('') }
}
