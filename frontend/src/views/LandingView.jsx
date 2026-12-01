import { useEffect, useRef, useState } from 'react'
import { ACTION, VIEW } from '../state/demoReducer.js'
import { useDemo } from '../state/DemoContext.jsx'
import { ConnectWalletModal } from '../components/ConnectWalletModal.jsx'
import { useI18n } from '../i18n/LocaleContext.jsx'

// 首页 = 三屏叙事，一屏一屏吸附滚动。第 3 屏回答赛道：为什么上链，为什么还要 Reactive。
const SCREEN_IDS = ['hero', 'how', 'why']
const WHY_IDS = [1, 2]

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function LandingView() {
  const { state, dispatch } = useDemo()
  const { locale, t } = useI18n()
  const latin = locale === 'en'
  const titleWords = latin
    ? [
        { side: 'ghost', chars: ['D', 'O', 'U', 'B', 'T'], tag: '01 / DOUBT', offset: 0 },
        { side: 'solid', chars: ['A', 'G', 'A', 'I', 'N'], tag: '02 / VERIFY', offset: 5 },
      ]
    : [
        { side: 'ghost', chars: ['不', '信'], tag: '01 / DOUBT', offset: 0 },
        { side: 'solid', chars: ['再', '验'], tag: '02 / VERIFY', offset: 2 },
      ]
  const steps = [1, 2, 3, 4].map((n) => [String(n).padStart(2, '0'), t(`step.${n}.title`), t(`step.${n}.text`)])
  const runChars = Array.from(t('why.titleB'))
  const pains = WHY_IDS.map((n) => ({
    num: String(n).padStart(2, '0'),
    title: t(`why.${n}.title`),
    pain: t(`why.${n}.pain`),
    fix: t(`why.${n}.fix`),
  }))
  const screens = SCREEN_IDS.map((id) => ({ id, label: t(`screen.${id}`) }))
  const connected = Boolean(state.walletConnected)
  const [showWallet, setShowWallet] = useState(false)
  const [active, setActive] = useState(0)
  const heroRef = useRef(null)
  const scrollerRef = useRef(null)
  const activeRef = useRef(0)
  const walletOpenRef = useRef(false)
  const goToRef = useRef(() => {})

  walletOpenRef.current = showWallet

  const goTo = (index) => {
    const root = scrollerRef.current
    if (!root) return
    const next = Math.max(0, Math.min(SCREEN_IDS.length - 1, index))
    activeRef.current = next
    setActive(next)
    root.scrollTo({
      top: next * root.clientHeight,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    })
  }
  goToRef.current = goTo

  useEffect(() => {
    document.documentElement.classList.add('is-landing-page')
    document.body.classList.add('is-landing')
    return () => {
      document.documentElement.classList.remove('is-landing-page')
      document.body.classList.remove('is-landing')
      document.documentElement.style.removeProperty('--ps-scroll')
    }
  }, [])

  useEffect(() => {
    const hero = heroRef.current
    if (!hero || prefersReducedMotion()) return undefined
    let frame = 0
    const onMove = (event) => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const x = (event.clientX / window.innerWidth - 0.5) * 2
        const y = (event.clientY / window.innerHeight - 0.5) * 2
        hero.style.setProperty('--mx', x.toFixed(3))
        hero.style.setProperty('--my', y.toFixed(3))
      })
    }
    window.addEventListener('mousemove', onMove, { passive: true })
    return () => {
      window.removeEventListener('mousemove', onMove)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  useEffect(() => {
    const root = scrollerRef.current
    if (!root) return undefined
    let frame = 0

    const syncFromScroll = () => {
      const height = Math.max(root.clientHeight, 1)
      const clamped = Math.min(1, root.scrollTop / (height * 0.75))
      document.documentElement.style.setProperty('--ps-scroll', clamped.toFixed(3))
      const next = Math.max(0, Math.min(SCREEN_IDS.length - 1, Math.round(root.scrollTop / height)))
      if (activeRef.current !== next) {
        activeRef.current = next
        setActive(next)
      }
    }

    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        syncFromScroll()
      })
    }

    const onKey = (event) => {
      const typing = event.target?.closest?.('input, textarea, select, [contenteditable="true"]')
      if (typing) return
      const onControl = event.target?.closest?.('button, a')
      if (onControl && (event.key === ' ' || event.key === 'Enter')) return
      const down = event.key === 'ArrowDown' || event.key === 'PageDown' || (event.key === ' ' && !event.shiftKey)
      const up = event.key === 'ArrowUp' || event.key === 'PageUp' || (event.key === ' ' && event.shiftKey)
      if (!down && !up && event.key !== 'Home' && event.key !== 'End') return
      if (walletOpenRef.current) return
      event.preventDefault()
      if (event.key === 'Home') goToRef.current(0)
      else if (event.key === 'End') goToRef.current(SCREEN_IDS.length - 1)
      else goToRef.current(activeRef.current + (down ? 1 : -1))
    }

    const onTop = () => goToRef.current(0)

    root.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('keydown', onKey)
    window.addEventListener('cm-scroll-top', onTop)
    syncFromScroll()

    return () => {
      root.removeEventListener('scroll', onScroll)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('cm-scroll-top', onTop)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  useEffect(() => {
    const nodes = document.querySelectorAll('.ps-reveal')
    if (!('IntersectionObserver' in window)) {
      nodes.forEach((node) => node.classList.add('is-in'))
      return undefined
    }
    const root = scrollerRef.current
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in')
            observer.unobserve(entry.target)
          }
        })
      },
      { root, threshold: 0.35 },
    )
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [])

  const openWallet = () => setShowWallet(true)
  const goWorkspace = () => dispatch({ type: ACTION.NAVIGATE, view: VIEW.WORKSPACE })
  const primaryAction = connected ? goWorkspace : openWallet
  const primaryLabel = connected ? t('landing.enter') : t('landing.connect')

  return (
    <>
    <div className="landing landing-snap" ref={scrollerRef}>
      <section className={`ps-screen ps-hero${active === 0 ? ' is-active' : ''}`} ref={heroRef} id="ps-hero">
        <div className="ps-depth">
          <div className="ps-orbit" aria-hidden="true">
            <i /><i /><i /><i />
            <span className="ps-orbit-core" />
          </div>
          <h1 className={`ps-title${latin ? ' is-latin' : ''}`} aria-label={t('landing.ariaTitle')}>
            {titleWords.map(({ side, chars, tag, offset }) => (
              <span className={`ps-word ps-word-${side}`} key={side} aria-hidden="true">
                {chars.map((char, index) => (
                  <span className="ps-char" key={`${side}-${index}`} style={{ '--i': offset + index }}>
                    <span
                      className={`ps-char-face ps-char-${side === 'ghost' ? 'outline' : 'fill'}${side === 'solid' && index === chars.length - 1 ? ' is-accent' : ''}`}
                      data-char={char}
                    >
                      {char}
                    </span>
                  </span>
                ))}
                <span className="ps-word-tag">{tag}</span>
              </span>
            ))}
          </h1>
        </div>

        <div className="ps-foot">
          <div className="ps-meta">
            <span className="ps-beta">{t('landing.beta')}</span>
            <span>{t('landing.place')}</span>
          </div>
          <p className="ps-lead">{t('landing.lead')}</p>
          <p className="ps-sub">{t('landing.sub')}</p>
          <div className="ps-cta-row">
            <button type="button" className="ps-cta" onClick={primaryAction}>
              <span className="ps-cta-glow" aria-hidden="true" />
              <span className="ps-cta-main">{primaryLabel}</span>
              <span className="ps-cta-arrow" aria-hidden="true">→</span>
            </button>
            <span className="ps-cta-hint">
              {connected ? t('landing.ready') : t('landing.walletHint')}
            </span>
          </div>
        </div>

        <button type="button" className="ps-scroll-cue" onClick={() => goTo(1)} aria-label={t('landing.next')}>
          <span>SCROLL</span>
          <i aria-hidden="true" />
        </button>
      </section>

      <section className={`ps-screen ps-section ps-how${active === 1 ? ' is-active' : ''}`} id="ps-how">
        <header className="ps-section-head ps-snap-rise" style={{ '--d': 0 }}>
          <span className="ps-kicker"><i aria-hidden="true" />{t('landing.kickerSteps')} <em>/ 04 STEPS</em></span>
          <h2 className="ps-section-title">{t('landing.howTitleA')}<span>{t('landing.howTitleB')}</span></h2>
          <p className="ps-section-lead">{t('landing.howLead')}</p>
        </header>
        <div className="ps-cards3d ps-snap-rise" style={{ '--d': 1 }}>
          {steps.map(([num, title, text], index) => (
            <article
              className="ps-card3d ps-reveal"
              key={num}
              style={{ '--i': index }}
            >
              <span className="ps-card3d-ghost" aria-hidden="true">{num}</span>
              <span className="ps-card3d-node" aria-hidden="true" />
              <span className="ps-card3d-num">{num}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
        <p className="ps-section-note ps-snap-rise" style={{ '--d': 2 }}>{t('landing.note')}</p>
      </section>

      <section className={`ps-screen ps-section ps-why${active === 2 ? ' is-active' : ''}`} id="ps-why">
        <header className="ps-section-head ps-snap-rise" style={{ '--d': 0 }}>
          <span className="ps-kicker"><i aria-hidden="true" />{t('why.kicker')} <em>/ {t('why.kickerEm')}</em></span>
          <h2 className="ps-why-title">
            <span className="ps-why-title-leave">{t('why.titleA')}</span>
            <span className="ps-why-title-run">
              {runChars.map((char, index) => (
                <span
                  className={`ps-why-char${index === runChars.length - 1 ? ' is-last' : ''}`}
                  key={`${char}-${index}`}
                  style={{ '--i': index }}
                >
                  {char === ' ' ? '\u00A0' : char}
                </span>
              ))}
            </span>
          </h2>
          <p className="ps-section-lead">{t('why.lead')}</p>
        </header>
        <div className="ps-why-grid ps-snap-rise" style={{ '--d': 1 }}>
          {pains.map((item) => (
            <article className="ps-why-card" key={item.num}>
              <span className="ps-card3d-num">{item.num}</span>
              <h3>{item.title}</h3>
              <p className="ps-why-pain">{item.pain}</p>
              <p className="ps-why-fix">{item.fix}</p>
            </article>
          ))}
        </div>
        <p className="ps-section-note ps-snap-rise" style={{ '--d': 2 }}>{t('why.note')}</p>
      </section>
    </div>

      <nav className="ps-snap-rail" aria-label={t('landing.rail')}>
        {screens.map((screen, index) => (
          <button
            type="button"
            key={screen.id}
            className={active === index ? 'is-active' : ''}
            aria-current={active === index ? 'true' : undefined}
            onClick={() => goTo(index)}
          >
            <i aria-hidden="true" />
            <span>{String(index + 1).padStart(2, '0')}</span>
            <em>{screen.label}</em>
          </button>
        ))}
      </nav>

      {showWallet && <ConnectWalletModal onClose={() => setShowWallet(false)} />}
    </>
  )
}
