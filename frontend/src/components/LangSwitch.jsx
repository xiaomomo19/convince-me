import { useI18n } from '../i18n/LocaleContext.jsx'

export function LangSwitch() {
  const { locale, setLocale, t } = useI18n()
  return (
    <div className="ps-lang" data-locale={locale} role="group" aria-label={t('lang.label')}>
      <span className="ps-lang-thumb" aria-hidden="true" />
      <button
        type="button"
        className={locale === 'en' ? 'is-on' : ''}
        aria-pressed={locale === 'en'}
        onClick={() => setLocale('en')}
      >
        EN
      </button>
      <button
        type="button"
        className={locale === 'zh' ? 'is-on' : ''}
        aria-pressed={locale === 'zh'}
        onClick={() => setLocale('zh')}
      >
        中文
      </button>
    </div>
  )
}
