import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { formatDetail, messageText, shownName, subjectOf, translate } from './messages.js'

const LocaleContext = createContext(null)
const STORAGE_KEY = 'cm-locale'

function initialLocale() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (saved === 'zh' || saved === 'en') return saved
    const lang = window.navigator.language || 'zh'
    return lang.toLowerCase().startsWith('zh') ? 'zh' : 'en'
  } catch {
    return 'zh'
  }
}

export function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState(initialLocale)

  const setLocale = useCallback((next) => {
    if (next !== 'zh' && next !== 'en') return
    setLocaleState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // 浏览器禁用存储时，这次访问仍然可以切换。
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
    document.documentElement.dataset.locale = locale
    document.title = translate(locale, 'meta.title')
  }, [locale])

  const t = useCallback((key, vars) => translate(locale, key, vars), [locale])
  const name = useCallback((value) => shownName(value, t), [t])
  const detail = useCallback((value) => formatDetail(value, t), [t])
  const subject = useCallback((text, id) => subjectOf(text, id, t), [t])
  const msg = useCallback((value) => messageText(value, t), [t])

  const value = useMemo(
    () => ({ locale, setLocale, t, name, detail, subject, msg }),
    [locale, setLocale, t, name, detail, subject, msg],
  )

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export function useI18n() {
  const ctx = useContext(LocaleContext)
  if (!ctx) throw new Error('useI18n must be used within LocaleProvider')
  return ctx
}
