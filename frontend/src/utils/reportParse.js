// 从报告全文里抽出「检测结果」表和「结论」段，供两份报告对照。
// 同时认中文分栏（限值 / 实测 / 符合·超标）和英文分栏（Limit / Measured / Compliant·Exceeds limit）。
// 章节名大小写不敏感；折行拼接时中文不加空格、英文补一个空格，避免把两个单词粘在一起。

const RULE = /^[═─=\-]{4,}$/
const CN_RESULT = /^(.+?)\s{2,}限值\s+(.+?)\s{2,}实测\s+(.+?)\s{2,}(符合|超标.*)$/
// 英文排版里偶尔出现单空格分栏（如 "counts/L Measured"），所以 Limit→Measured 用 \s+；
// verdict 前仍要求 2+ 空格，用来把含空格的实测值（"< 900 counts/L"）完整圈出来。
const EN_RESULT = /^(.+?)\s{2,}Limit\s+(.+?)\s+Measured\s+(.+?)\s{2,}(Compliant\b.*|Exceeds\s+limit.*|Non-?compliant.*|Fail(?:ed)?.*)$/i
const SECTION_RESULTS = /^(检测结果|analytical results|test results)$/i
const SECTION_CONCLUSION = /^(结论|conclusion)$/i
const CONCLUSION_END = /^(报告签发|注[：:]|Issued by\b|Note[：:])/i

function isPass(verdict) {
  const v = verdict.trim()
  if (v.startsWith('符合')) return true
  return /^compliant\b/i.test(v)
}

function parseResultLine(line) {
  const match = line.match(CN_RESULT) || line.match(EN_RESULT)
  if (!match) return null
  const verdict = match[4].trim()
  return {
    name: match[1].trim(),
    limit: match[2].trim(),
    result: match[3].trim(),
    pass: isPass(verdict),
    verdict,
  }
}

// 中文折行本来就不断词，直接拼；英文（或中英混排里相邻两个西文词）补一个空格。
function joinConclusion(lines) {
  return lines.reduce((out, line) => {
    if (!out) return line
    const needSpace = /[A-Za-z0-9,.;:)\]]$/.test(out) && /^[A-Za-z0-9(\[]/.test(line)
    return out + (needSpace ? ' ' : '') + line
  }, '')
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
    if (SECTION_RESULTS.test(line)) {
      section = 'results'
      return
    }
    if (SECTION_CONCLUSION.test(line)) {
      section = 'conclusion'
      return
    }
    if (section === 'conclusion') {
      if (CONCLUSION_END.test(line)) {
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
  return { items, conclusion: joinConclusion(conclusionLines) }
}
