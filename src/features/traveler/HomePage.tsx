import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Bike, Camera, MapPin, Play, Wheat } from 'lucide-react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useAppState } from '../../store/AppStateProvider'
import { districts, type RegionId } from '../../domain/districts'
import { calculateBookingRevenue, type BookingDuration } from '../../domain/revenueShare'
import type { CompanionService } from '../../domain/types'
import type { HeroSceneHandle } from './home/heroScene'

/* ───────── content ───────── */
const heroScenes = [
  { image: '/home/coast-hd.webp', title: '東海岸', sub: 'East Coast · 台11線', coord: 'East Coast / Route 11' },
  { image: '/photos/valley-hero.webp', title: '花東縱谷', sub: 'Rift Valley · 台9線', coord: 'East Rift Valley / Route 9' },
  { image: '/photos/pomelo-orchard.webp', title: '文旦果園', sub: 'Pomelo Orchard · 瑞穗', coord: 'Ruisui · Pomelo Orchard' },
]
const SCENE_MS = 6500
/** party sizes priced in proposal Table 8 (三方分潤分配表) */
const PARTY_SIZES = [2, 4, 6] as const
const roles = ['單車秘境旅伴', '農村文化旅伴', '隨行攝影旅伴']

const depthOptions: Array<{ value: CompanionService; label: string; note: string }> = [
  { value: 'companionship', label: '純陪同', note: '帶路、拍照、聊天，輕鬆走' },
  { value: 'local-information', label: '生態文化解說', note: '農村、原民文化與縱谷地景' },
]
const skillOptions = [
  { value: '單車秘境', note: '稻浪小路', image: '/photos/valley-trail.webp', Icon: Bike },
  { value: '農村文化', note: '文旦果園', image: '/photos/pomelo-orchard.webp', Icon: Wheat },
  { value: '隨行攝影', note: '打卡不求人', image: '/photos/river-study.webp', Icon: Camera },
] as const

const daySteps = [
  { time: '09:30', title: '瑞穗車站・旅伴接手', note: '大學生旅伴舉著柚子牌，等你下火車。', image: '/home/train-coast.webp' },
  { time: '10:30', title: '單車穿過稻浪', note: '縱谷小路、秘境水圳，旅伴幫你拍下每一格。', image: '/photos/valley-trail.webp' },
  { time: '12:00', title: '木日光文旦驛站・果園野餐', note: '行程的彈性集散地，在柚樹下吃午餐。', image: '/photos/pomelo-orchard.webp' },
  { time: '14:00', title: '柚香手作', note: '柚皮、柚花、月桃——把季節帶回家。', image: '/photos/pomelo-kitchen.webp' },
  { time: '16:00', title: '舞鶴台地・換班接力', note: '下一位攝影專長旅伴接手，追夕陽。', image: '/photos/tea-harvest.webp' },
  { time: '17:30', title: '縱谷夕陽・回到月台', note: '留一顆文旦給明年的自己。', image: '/photos/valley-hero.webp' },
]

const routeArt: Record<RegionId, { image: string; tag: string; note: string; pop?: string }> = {
  taroko: { image: '/home/taroko.webp', tag: '峽谷', note: '峽谷步道、溪谷景觀，出發前確認交通管制。' },
  'coast-11': { image: '/home/train-coast.webp', tag: '海線', note: '海岸景點分散，旅伴幫你串起停靠點。' },
  'valley-9': { image: '/photos/valley-hero.webp', tag: '示範據點', note: '稻田、溫泉、小鎮——木日光文旦驛站就在這。', pop: '/home/lily.webp' },
  'south-link': { image: '/home/coast.webp', tag: '山接海', note: '山線接海線，確認班次與補給點再出發。', pop: '/home/sugarapple.webp' },
}

const portals = [
  { cls: 'p1', to: '/explore', kicker: 'Traveler', role: '我是旅客', items: ['沿著花東走・蒐集印章', '地方體驗預約', '找在地旅伴・需求廣場'], go: '開始探索', image: '/photos/valley-trail.webp', badge: '/home/peel-0.webp' },
  { cls: 'p2', to: '/companion', kicker: 'Local Guide', role: '我想當旅伴', items: ['旅伴工作台', '公開需求・報價媒合', '青年協作任務'], go: '加入旅伴聯盟', image: '/photos/river-study.webp' },
  { cls: 'p3', to: '/operator', kicker: 'Partner', role: '我是在地業者', items: ['體驗與預約管理', '發布青年任務', '跨店優惠・地方共創'], go: '成為合作店家', image: '/photos/pomelo-kitchen.webp', badge: '/home/lily.webp' },
]

/* ───────── helpers ───────── */
type Seg = string | { em: string }
/** Splits heading text into per-character spans so GSAP can stagger them; screen readers still get the plain text. */
function Split({ lines }: { lines: Seg[][] }) {
  const plain = lines.map((l) => l.map((s) => (typeof s === 'string' ? s : s.em)).join('')).join('')
  return <><span className="vh-sr">{plain}</span><span aria-hidden="true">{lines.map((line, li) => <span key={li} className="vh-line">{line.flatMap((seg, si) => {
    const text = typeof seg === 'string' ? seg : seg.em
    return [...text].map((ch, ci) => <span key={`${si}-${ci}`} className="vh-cw">{typeof seg === 'string' ? <span className="vh-ch">{ch}</span> : <em><span className="vh-ch">{ch}</span></em>}</span>)
  })}</span>)}</span></>
}
const canAnimate = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !/jsdom/i.test(navigator.userAgent)
const prefersReduced = () => canAnimate() && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function useCountUp(target: number, run: boolean, decimals = 0, ms = 1600) {
  const [value, setValue] = useState(run && !canAnimate() ? target : 0)
  useEffect(() => {
    if (!run) return
    if (!canAnimate() || prefersReduced()) { setValue(target); return }
    const t0 = performance.now(); let raf = 0
    const tick = (now: number) => { const p = Math.min(1, (now - t0) / ms); setValue(target * (1 - Math.pow(1 - p, 4))); if (p < 1) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, run, ms])
  return value.toLocaleString('en', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}
function useInView<T extends Element>(threshold = 0.2) {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect() } }, { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [threshold])
  return [ref, inView] as const
}
function Count({ to, run, dec = 0 }: { to: number; run: boolean; dec?: number }) { return <>{useCountUp(to, run, dec)}</> }

/* ───────── page ───────── */
export function HomePage() {
  const state = useAppState()
  const root = useRef<HTMLDivElement>(null)

  /* hero: WebGL scene + chapters */
  const heroRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<HeroSceneHandle | null>(null)
  const [scene, setScene] = useState(0)
  const [webgl, setWebgl] = useState(false)
  useEffect(() => {
    if (!canAnimate() || !heroRef.current || !canvasRef.current) return
    let cancelled = false
    import('./home/heroScene').then(({ createHeroScene }) => {
      if (cancelled || !heroRef.current || !canvasRef.current) return
      const handle = createHeroScene(heroRef.current, canvasRef.current, heroScenes.map((s) => s.image), prefersReduced())
      if (handle) { sceneRef.current = handle; setWebgl(true) }
    }).catch(() => undefined)
    return () => { cancelled = true; sceneRef.current?.destroy(); sceneRef.current = null }
  }, [])
  useEffect(() => { sceneRef.current?.show(scene) }, [scene])
  // hero fills exactly the viewport below the shared header + demo strip
  useEffect(() => {
    const hero = heroRef.current
    if (!hero) return
    const fit = () => { const top = hero.getBoundingClientRect().top + window.scrollY; hero.style.setProperty('--vh-hero-top', `${Math.max(0, Math.round(top))}px`) }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  useEffect(() => {
    if (prefersReduced() || !canAnimate()) return
    const id = window.setTimeout(() => setScene((s) => (s + 1) % heroScenes.length), SCENE_MS)
    return () => window.clearTimeout(id)
  }, [scene])

  /* configurator */
  const [duration, setDuration] = useState<BookingDuration>('half-day')
  const [depth, setDepth] = useState<CompanionService>('local-information')
  const [skill, setSkill] = useState<(typeof skillOptions)[number]['value']>('單車秘境')
  const [party, setParty] = useState<number>(2)
  const revenue = useMemo(() => calculateBookingRevenue({ duration, partySize: party, assumptions: state.revenueAssumptions }), [duration, party, state.revenueAssumptions])
  const quote = revenue.ok ? revenue.value : null
  const [shownTotal, setShownTotal] = useState(quote?.gross ?? 0)
  useEffect(() => {
    const target = quote?.gross ?? 0
    if (!canAnimate() || prefersReduced()) { setShownTotal(target); return }
    const from = shownTotal, t0 = performance.now(); let raf = 0
    const tick = (now: number) => { const p = Math.min(1, (now - t0) / 600); setShownTotal(Math.round(from + (target - from) * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote?.gross])
  const skillMeta = skillOptions.find((s) => s.value === skill) ?? skillOptions[0]
  const depthLabel = depthOptions.find((d) => d.value === depth)?.label ?? ''
  const searchHref = `/companions?${new URLSearchParams({ destination: '花東縱谷台9線', duration, partySize: String(party), service: depth, meetingPoint: '木日光文旦驛站入口' }).toString()}`

  /* day (peel) scrub */
  const peelRef = useRef<HTMLElement>(null)
  const spriteRef = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0)
  /* train */
  const trackRef = useRef<HTMLDivElement>(null)
  const trainRef = useRef<HTMLImageElement>(null)
  useEffect(() => {
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        const peel = peelRef.current, sprite = spriteRef.current
        if (peel && sprite) {
          const r = peel.getBoundingClientRect(), span = r.height - window.innerHeight
          const p = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0
          sprite.style.backgroundPosition = `${(Math.round(p * 11) / 11) * 100}% 0`
          setStep(Math.min(daySteps.length - 1, Math.floor(p * daySteps.length)))
        }
        const track = trackRef.current, train = trainRef.current
        if (track && train) {
          const q = 1 - track.getBoundingClientRect().top / window.innerHeight, w = train.getBoundingClientRect().width
          train.style.transform = `translateX(${-w + q * (track.clientWidth + w) * 0.9}px)`
        }
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    onScroll()
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) }
  }, [])

  /* experiences: cursor-follow preview */
  const experiences = state.experiences.filter((e) => e.published).slice(0, 5)
  const cursorRef = useRef<HTMLDivElement>(null)
  const [hoverImg, setHoverImg] = useState<string | null>(null)
  useEffect(() => {
    if (!canAnimate() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const el = cursorRef.current
    if (!el) return
    let cx = window.innerWidth / 2, cy = window.innerHeight / 2, x = cx, y = cy, raf = 0
    const move = (e: PointerEvent) => { cx = e.clientX; cy = e.clientY }
    const tick = () => {
      const nx = x + (cx - x) * 0.14, vx = nx - x; x = nx; y += (cy - y) * 0.14
      el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${Math.max(-12, Math.min(12, vx * 0.6))}deg) scale(${el.classList.contains('is-on') ? 1 : 0.6})`
      raf = requestAnimationFrame(tick)
    }
    window.addEventListener('pointermove', move, { passive: true })
    raf = requestAnimationFrame(tick)
    return () => { window.removeEventListener('pointermove', move); cancelAnimationFrame(raf) }
  }, [])

  /* stats */
  const [whyRef, whyIn] = useInView<HTMLDivElement>(0.15)
  /* routes rail (mobile arrows) */
  const railRef = useRef<HTMLDivElement>(null)
  const scrollRail = (dir: number) => { const rail = railRef.current, card = rail?.querySelector('.vh-route'); if (rail && card) rail.scrollBy({ left: dir * (card.getBoundingClientRect().width + 16), behavior: 'smooth' }) }

  /* reveal-on-scroll for simple blocks */
  useEffect(() => {
    const els = root.current?.querySelectorAll('.vh-reveal, .vh-reveal-sec')
    if (!els) return
    if (typeof IntersectionObserver === 'undefined') { els.forEach((el) => el.classList.add('is-in')); return }
    const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target) } }), { threshold: 0.12 })
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  /* GSAP: split headings, parallax, pinned horizontal routes */
  useLayoutEffect(() => {
    if (!canAnimate() || prefersReduced() || !root.current) return
    gsap.registerPlugin(ScrollTrigger)
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root)
      const scrubIn = (trigger: Element | string) => ({ trigger, start: 'top bottom', end: 'bottom top', scrub: true })
      q('.vh-split').forEach((h) => gsap.from(h.querySelectorAll('.vh-ch'), { yPercent: 110, rotate: 8, duration: 1, ease: 'expo.out', stagger: 0.035, scrollTrigger: { trigger: h, start: 'top 85%' } }))
      q('[data-speed]').forEach((d) => gsap.to(d, { y: () => Number((d as HTMLElement).dataset.speed) * 400, ease: 'none', scrollTrigger: scrubIn(d.parentElement ?? d) }))
      gsap.to(q('.vh-hero-ui'), { yPercent: -14, autoAlpha: 0.15, ease: 'none', scrollTrigger: { trigger: heroRef.current, start: 'top top', end: 'bottom top', scrub: true } })
      gsap.to(q('.vh-hero-top'), { yPercent: -120, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: heroRef.current, start: 'top top', end: '40% top', scrub: true } })
      gsap.fromTo(q('.vh-peel-bg span'), { xPercent: 12 }, { xPercent: -35, ease: 'none', scrollTrigger: scrubIn(peelRef.current!) })
      gsap.fromTo(q('.vh-why-word span'), { xPercent: 0 }, { xPercent: -21, ease: 'none', scrollTrigger: scrubIn(q('.vh-why')[0]) })
      gsap.fromTo(q('.vh-exp'), { x: -50, opacity: 0 }, { x: 0, opacity: 1, duration: 0.9, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: q('.vh-exp-list')[0], start: 'top 82%' } })
      gsap.fromTo(q('.vh-card'), { y: 70, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: q('.vh-bento')[0], start: 'top 85%' } })
      gsap.fromTo(q('.vh-portal'), { y: 90, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: 0.12, clearProps: 'transform', scrollTrigger: { trigger: q('.vh-portals')[0], start: 'top 85%' } })
      q('.vh-portal .vh-bg img').forEach((img) => gsap.fromTo(img, { yPercent: -8 }, { yPercent: 8, ease: 'none', scrollTrigger: scrubIn(img.closest('.vh-portal')!) }))
      gsap.fromTo(q('.vh-kv-art img'), { yPercent: 10, rotate: -3, scale: 0.92 }, { yPercent: -10, rotate: 2, scale: 1, ease: 'none', scrollTrigger: scrubIn(q('.vh-kv')[0]) })
      gsap.fromTo(q('.vh-kv-bg img'), { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: scrubIn(q('.vh-kv')[0]) })
      const mq = q('.vh-marquee-inner')[0]
      let skew = 0
      ScrollTrigger.create({ onUpdate: (s) => {
        const v = gsap.utils.clamp(-12, 12, s.getVelocity() / -180)
        if (Math.abs(v) > Math.abs(skew)) { skew = v; gsap.to(mq, { skewX: skew, duration: 0.2, overwrite: true, onComplete: () => { skew = 0; gsap.to(mq, { skewX: 0, duration: 0.8, ease: 'power3' }) } }) }
      } })
      const mm = gsap.matchMedia()
      mm.add('(min-width: 961px)', () => {
        gsap.fromTo(q('.vh-ticket'), { y: 70 }, { y: -40, ease: 'none', scrollTrigger: scrubIn(q('#match')[0]) })
        gsap.fromTo(q('.vh-c-ring'), { y: 40 }, { y: -40, ease: 'none', scrollTrigger: scrubIn(q('.vh-why')[0]) })
        const pin = q('.vh-routes-pin')[0] as HTMLElement, rail = railRef.current!
        pin.classList.add('is-pinned'); rail.classList.add('is-pinned')
        const dist = () => Math.max(0, rail.scrollWidth - window.innerWidth)
        // the shared site header is sticky, so pin just below it
        const headH = () => (document.querySelector('.site-header') as HTMLElement | null)?.offsetHeight ?? 82
        pin.style.setProperty('--vh-head', `${headH()}px`)
        const tl = gsap.timeline({ scrollTrigger: { trigger: pin, start: () => `top ${headH()}px`, end: () => `+=${dist() + window.innerHeight * 0.6}`, pin: true, pinType: 'transform', scrub: 0.7, invalidateOnRefresh: true, onRefresh: () => pin.style.setProperty('--vh-head', `${headH()}px`) } })
        tl.to({}, { duration: 0.25 }).to(rail, { x: () => -dist(), ease: 'none', duration: 1 }).to({}, { duration: 0.1 })
        q('.vh-route .vh-bg img').forEach((img) => tl.fromTo(img, { xPercent: -6 }, { xPercent: 6, ease: 'none', duration: 1 }, 0.25))
        return () => { pin.classList.remove('is-pinned'); rail.classList.remove('is-pinned'); gsap.set(rail, { x: 0 }) }
      })
    }, root)
    const refresh = () => ScrollTrigger.refresh()
    window.addEventListener('load', refresh)
    const t = window.setTimeout(refresh, 600)
    return () => { window.removeEventListener('load', refresh); window.clearTimeout(t); ctx.revert() }
  }, [])

  /* magnetic buttons (fine pointers) */
  useEffect(() => {
    if (!canAnimate() || prefersReduced() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const btns = [...(root.current?.querySelectorAll<HTMLElement>('.vh-magnet') ?? [])]
    const offs = btns.map((b) => {
      const move = (e: PointerEvent) => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.25}px,${(e.clientY - r.top - r.height / 2) * 0.35}px)` }
      const leave = () => { b.style.transition = 'transform .5s cubic-bezier(.2,.8,.2,1)'; b.style.transform = ''; window.setTimeout(() => { b.style.transition = '' }, 500) }
      b.addEventListener('pointermove', move); b.addEventListener('pointerleave', leave)
      return () => { b.removeEventListener('pointermove', move); b.removeEventListener('pointerleave', leave) }
    })
    return () => offs.forEach((off) => off())
  }, [])

  const chip = (pressed: boolean, onClick: () => void, body: ReactNode, extra = '') => <button type="button" className={`vh-chip ${extra}`} aria-pressed={pressed} onClick={onClick}>{body}</button>

  return <div className="vf-home" ref={root}>
    {/* ═════ HERO ═════ */}
    <section className={`vh-hero${webgl ? ' has-gl' : ''}`} aria-labelledby="home-title" ref={heroRef} style={{ ['--hero-img' as string]: `url(${heroScenes[scene].image})` }}>
      <canvas ref={canvasRef} className="vh-gl" aria-hidden="true" />
      <div className="vh-hero-veil" />
      <div className="vh-hero-top" aria-hidden="true">
        <div><span className="vh-mono">Eastern Taiwan · 23°30′N</span><span className="vh-mono">{heroScenes[scene].coord}</span></div>
        <div className="vh-hero-top-r"><span className="vh-mono">Season · 柚花 → 文旦</span><span className="vh-mono">Pomelo Blessings</span></div>
      </div>
      <div className="vh-hero-ui">
        <div className="vh-kicker"><em>NEW 新職業</em><span className="vh-eq" aria-hidden="true"><i /><i /><i /><i /><i /></span><span className="vh-roles" aria-label="縱谷自由客製旅伴"><span className="vh-roles-in" aria-hidden="true">{[...roles, roles[0]].map((r, i) => <b key={i}>{r}</b>)}</span></span><span className="vh-kick-tail">・大學生在地帶路</span></div>
        <h1 id="home-title" aria-label="今年聖旦，帶我去東海岸">
          <span className="vh-l" aria-hidden="true"><span>今年聖旦，</span></span>
          <span className="vh-l" aria-hidden="true"><span>帶我去<span className="vh-accent">東海岸<svg viewBox="0 0 300 20" preserveAspectRatio="none"><path d="M4 14 C 60 4, 140 4, 200 10 S 280 16, 296 6" /></svg></span></span></span>
        </h1>
        <div className="vh-hero-row">
          <p className="vh-lede">不跟團、不趕行程。像網購一樣選配你的一天——挑時長、挑解說深度，再挑一位懂縱谷的在地青年同行。</p>
          <nav className="vh-hero-actions" aria-label="開始規劃">
            <a className="vh-btn vh-btn-pomelo vh-magnet" href="#match">選配我的旅伴 <ArrowRight size={17} /></a>
            <Link className="vh-btn vh-btn-glass vh-magnet" to="/itinerary">排自己的行程</Link>
          </nav>
        </div>
        <div className="vh-chapters" role="tablist" aria-label="主視覺場景">
          {heroScenes.map((s, i) => <button key={s.title} type="button" role="tab" aria-selected={i === scene} className={i === scene ? 'is-on' : ''} onClick={() => setScene(i)} style={{ ['--dur' as string]: `${SCENE_MS}ms` }}>
            <span className="vh-bar"><i key={i === scene ? `on-${scene}` : 'off'} /></span><b>{s.title}</b><span className="vh-mono">{s.sub}</span>
          </button>)}
        </div>
      </div>
    </section>

    <div className="vh-marquee" aria-hidden="true"><div className="vh-marquee-inner"><div className="vh-marquee-track">
      {[0, 1].map((k) => <span key={k} className="vh-marquee-group"><span>Go East, Take Your Time</span><span>不跟團・不趕路</span><span>Pomelo Blessings</span><span>花蓮 → 臺東</span><span>Your Way, Your Guide</span><span>縱谷自由行動所</span></span>)}
    </div></div></div>

    {/* ═════ 01 CONFIGURATOR ═════ */}
    <section className="vh-sec" id="match" aria-labelledby="match-title">
      <div className="vh-deco" data-speed="-0.25" style={{ width: 'clamp(90px,12vw,180px)', right: '2%', top: '4%' }}><img src="/home/lily.webp" alt="" /></div>
      <div className="vh-deco vh-d2" data-speed="0.2" style={{ width: 'clamp(70px,8vw,130px)', left: '-1%', bottom: '8%' }}><img src="/home/peel-11.webp" alt="" /></div>
      <div className="vh-wrap">
        <div className="vh-head">
          <div><div className="vh-idx vh-mono">01 — Build your day</div><h2 id="match-title" className="vh-split"><Split lines={[['像網購一樣，'], ['選配你的旅伴']]} /></h2></div>
          <p className="vh-reveal">由大學生組成的在地旅伴聯盟，依專長彈性派單、多班次接力。選好時長與人數，價格與三方分潤即時透明。</p>
        </div>
        <div className="vh-config">
          <div className="vh-panel vh-reveal" role="group" aria-label="旅伴選配">
            <div className="vh-opt"><div className="vh-opt-label"><h3>① 時長</h3><span className="vh-mono">Duration</span></div>
              <div className="vh-chips">
                {chip(duration === 'half-day', () => setDuration('half-day'), <><b>半日 4h</b><small>NT${state.revenueAssumptions.halfDayPrice.toLocaleString()}／人・適合當日來回</small></>)}
                {chip(duration === 'full-day', () => setDuration('full-day'), <><b>全日 8h</b><small>NT${state.revenueAssumptions.fullDayPrice.toLocaleString()}／人・串聯多個場域</small></>)}
              </div></div>
            <div className="vh-opt"><div className="vh-opt-label"><h3>② 解說深度</h3><span className="vh-mono">Depth</span></div>
              <div className="vh-chips">{depthOptions.map((d) => <span key={d.value} style={{ display: 'contents' }}>{chip(depth === d.value, () => setDepth(d.value), <><b>{d.label}</b><small>{d.note}</small></>)}</span>)}</div></div>
            <div className="vh-opt"><div className="vh-opt-label"><h3>③ 旅伴專長</h3><span className="vh-mono">Skill</span></div>
              <div className="vh-chips">{skillOptions.map(({ value, note, Icon }) => <span key={value} style={{ display: 'contents' }}>{chip(skill === value, () => setSkill(value), <><b><Icon size={17} className="vh-ico" aria-hidden="true" />{value}</b><small>{note}</small></>)}</span>)}</div></div>
            <div className="vh-opt"><div className="vh-opt-label"><h3>④ 同行人數</h3><span className="vh-mono">Party</span></div>
              <div className="vh-chips">{PARTY_SIZES.map((n) => <span key={n} style={{ display: 'contents' }}>{chip(party === n, () => setParty(n), <><b>{n}</b><small>人</small></>, 'vh-chip-sq')}</span>)}</div></div>
          </div>
          <aside className="vh-ticket vh-reveal" aria-label="預約試算" aria-live="polite">
            <div className="vh-tk-photo" style={{ backgroundImage: `url(${skillMeta.image})` }} />
            <img className="vh-tk-sun" src="/home/peel-0.webp" alt="" aria-hidden="true" />
            <span className="vh-mono">Your Valley Ticket · 試算</span>
            <div className="vh-tk-title">{duration === 'half-day' ? '半日 4h' : '全日 8h'}・{depthLabel}<br />{skill}旅伴</div>
            <div className="vh-tk-tags"><span>花東縱谷台9線</span><span>木日光文旦驛站集合</span><span>至少前一日預約</span></div>
            {quote ? <>
              <div className="vh-tk-price"><b data-testid="quote-total">{shownTotal.toLocaleString()}</b><span>NT$ 總額 · {quote.perPersonPrice.toLocaleString()}／人 × {party}</span></div>
              <div>
                <div className="vh-split-bar" aria-hidden="true"><i style={{ flexBasis: `${(quote.youthShare / quote.gross) * 100}%` }} /><i style={{ flexBasis: `${(quote.operatorShare / quote.gross) * 100}%` }} /><i style={{ flexBasis: `${(quote.platformShare / quote.gross) * 100}%` }} /></div>
                <div className="vh-split-legend">
                  <div><em className="c1" />青年旅伴<b>{quote.youthShare.toLocaleString()}</b></div>
                  <div><em className="c2" />在地業者<b>{quote.operatorShare.toLocaleString()}</b></div>
                  <div><em className="c3" />平台營運<b>{quote.platformShare.toLocaleString()}</b></div>
                </div>
                <dl className="vh-formula" aria-label="三方分潤計算">
                  <div><dt>供給池 V</dt><dd>{quote.supplyPool.toLocaleString()}</dd></div>
                  <div><dt>vY＋vB</dt><dd>{Math.round(quote.youthStandaloneValue + quote.operatorStandaloneValue).toLocaleString()}</dd></div>
                  <div><dt>青年／業者／平台</dt><dd>{quote.youthPercent}%／{quote.operatorPercent}%／{quote.platformPercent}%</dd></div>
                </dl>
              </div>
            </> : <p>{revenue.ok ? '' : revenue.error}</p>}
            <Link className="vh-btn vh-magnet" to={searchHref}>依條件找旅伴 <ArrowRight size={17} /></Link>
          </aside>
        </div>
        <p className="vh-note">＊依計畫書表 8 三方分潤：平台先取 {Math.round(state.revenueAssumptions.platformRate * 100)}%，其餘供給池 V 依 Shapley Value 由青年與業者分配；旅伴與價格為展示示意。</p>
      </div>
    </section>

    {/* ═════ 02 A DAY (peel) ═════ */}
    <section className="vh-peel" ref={peelRef} aria-labelledby="day-title" id="day">
      <div className="vh-peel-stick">
        <div className="vh-peel-bg" aria-hidden="true"><span>文旦</span></div>
        <div className="vh-peel-visual" aria-hidden="true">
          <div className="vh-ring" />
          <div className="vh-peel-sprite" ref={spriteRef} />
          <div className="vh-peel-clock">{daySteps[step].time}</div>
          <div className="vh-peel-thumb"><img key={daySteps[step].image} src={daySteps[step].image} alt="" /></div>
        </div>
        <div className="vh-peel-text">
          <span className="vh-mono">02 — A day, peeled open</span>
          <h2 id="day-title">剝開縱谷的<br />一天</h2>
          <ol className="vh-steps">{daySteps.map((s, i) => <li key={s.time} className={i === step ? 'is-on' : ''}><time>{s.time}</time><div><b>{s.title}</b><small>{s.note}</small></div></li>)}</ol>
        </div>
      </div>
    </section>

    {/* ═════ 03 EXPERIENCES ═════ */}
    <section className="vh-sec" id="exp" aria-labelledby="exp-title">
      <div className="vh-deco" data-speed="-0.3" style={{ width: 'clamp(80px,10vw,150px)', right: '4%', top: '6%' }}><img src="/home/sugarapple.webp" alt="" /></div>
      <div className="vh-wrap">
        <div className="vh-head">
          <div><div className="vh-idx vh-mono">03 — Local experiences</div><h2 id="exp-title" className="vh-split"><Split lines={[['先看看，'], ['縱谷有什麼']]} /></h2></div>
          <p className="vh-reveal">和在地家人一起備料、編織、採茶。每一個體驗都能加進行程，再請旅伴陪你走一段。</p>
        </div>
        <ul className="vh-exp-list">
          {experiences.map((exp, i) => <li key={exp.id} className="vh-exp" onMouseEnter={() => setHoverImg(exp.image)} onMouseLeave={() => setHoverImg(null)}>
            <Link to={`/experiences/${exp.id}`} onFocus={() => setHoverImg(null)}>
              <span className="vh-n">{String(i + 1).padStart(2, '0')}</span>
              <span className="vh-thumb"><img src={exp.image} alt="" loading="lazy" /></span>
              <h3>{exp.title}</h3>
              <span className="vh-meta">{exp.location}<b>{exp.durationMinutes} 分鐘</b></span>
              <span className="vh-go" aria-hidden="true"><ArrowUpRight size={18} /></span>
            </Link>
          </li>)}
        </ul>
        <div className="vh-exp-foot"><span className="vh-note">＊體驗內容與時長為示意資料，可加入行程後再選配旅伴。</span><Link to="/experiences" className="vh-text-link">瀏覽全部體驗 <ArrowRight size={16} /></Link></div>
      </div>
      <div className={`vh-cursor${hoverImg ? ' is-on' : ''}`} ref={cursorRef} aria-hidden="true">{experiences.map((exp) => <img key={exp.id} src={exp.image} alt="" className={hoverImg === exp.image ? 'is-on' : ''} />)}</div>
    </section>

    {/* ═════ 04 ROUTES ═════ */}
    <section className="vh-routes" id="routes" aria-labelledby="routes-title">
      <div className="vh-routes-pin">
        <div className="vh-wrap">
          <div className="vh-head">
            <div><div className="vh-idx vh-mono">04 — Four ways east</div><h2 id="routes-title" className="vh-split"><Split lines={[['走山線，'], ['還是海線']]} /></h2></div>
            <div className="vh-routes-side"><p className="vh-reveal">花蓮到臺東的四段路。先選一條，再決定要停多久、找誰同行。</p>
              <div className="vh-rail-ctrl"><button type="button" aria-label="上一條路線" onClick={() => scrollRail(-1)}>←</button><button type="button" aria-label="下一條路線" onClick={() => scrollRail(1)}>→</button></div></div>
          </div>
        </div>
        <div className="vh-rail" ref={railRef} tabIndex={0} aria-label="花東四段路線">
          {districts.map((region, i) => { const art = routeArt[region.id]; return <Link key={region.id} className="vh-route" to={`/explore/${region.id}`} aria-label={`探索${region.name}`}>
            <div className="vh-bg"><img src={art.image} alt="" loading="lazy" /></div>
            {art.pop && <img className="vh-pop" src={art.pop} alt="" />}
            <span className="vh-no">{String(i + 1).padStart(2, '0')}</span><span className="vh-tag">{art.tag}</span>
            <span className="vh-mono">{region.road}</span><h3>{region.name}</h3><p>{art.note}</p>
          </Link> })}
          <div className="vh-route-end"><span className="vh-mono">Next stop</span><h3>還沒決定<br />讓旅伴幫你排</h3><Link className="vh-btn vh-btn-pomelo vh-magnet" to="/explore/map">看路線地圖 <ArrowRight size={17} /></Link></div>
        </div>
      </div>
    </section>

    {/* ═════ 05 WHY NOW ═════ */}
    <section className="vh-sec vh-why" aria-labelledby="why-title">
      <div className="vh-why-word" aria-hidden="true"><span>STAY LONGER · 多留一天 · STAY LONGER · 多留一天 ·</span></div>
      <div className="vh-wrap">
        <div className="vh-head">
          <div><div className="vh-idx vh-mono">05 — Why now</div><h2 id="why-title" className="vh-split"><Split lines={[['旅人來了，'], ['卻停太短']]} /></h2></div>
          <p className="vh-reveal">自由行是主流，但大多數旅客當天就走。用半日、一日的真人陪伴，把「路過」變成「停留」。</p>
        </div>
        <div className={`vh-bento${whyIn ? ' is-in' : ''}`} ref={whyRef}>
          <article className="vh-card vh-c-ring">
            <div className="vh-ringbox"><svg viewBox="0 0 120 120" aria-hidden="true"><circle className="trk" cx="60" cy="60" r="52" /><circle className="val" cx="60" cy="60" r="52" /></svg>
              <div className="vh-ring-num"><b><Count to={92} run={whyIn} /></b><span>%</span></div></div>
            <div><span className="vh-mono">Self-planned</span><h3>自行規劃行程</h3><p>十個旅人裡，九個自己排行程——客製化的旅伴服務有很大空間。</p></div>
          </article>
          <article className="vh-card vh-c-cars">
            <span className="vh-mono">Day trips</span>
            <div className="vh-big"><b><Count to={79.1} dec={1} run={whyIn} /></b><span>%</span></div>
            <div className="vh-cars" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < 8 ? 'on' : ''} style={{ ['--d' as string]: `${i * 0.09}s` }} />)}</div>
            <h3>當日來回旅次</h3><p>十趟有八趟當天就走，半日、一日體驗正好接住。</p>
          </article>
          <article className="vh-card vh-c-bars">
            <span className="vh-mono">Spend per trip</span>
            <div className="vh-bars" aria-hidden="true">
              <div className="vh-barcol" style={{ ['--h' as string]: 0.24 }}><span>NT$<b><Count to={1372} run={whyIn} /></b></span><i /><em>當日來回</em></div>
              <div className="vh-barcol hi" style={{ ['--h' as string]: 1 }}><span>NT$<b><Count to={5714} run={whyIn} /></b></span><i /><em>過夜旅客</em></div>
            </div>
            <h3>停留越久，消費越深</h3><p>當日來回只有過夜旅客的四分之一。</p>
          </article>
          <article className="vh-card vh-c-dots">
            <span className="vh-mono">Pomelo fields</span>
            <div className="vh-big"><b><Count to={1066} run={whyIn} /></b><span>公頃</span></div>
            <div className="vh-dots" aria-hidden="true">{Array.from({ length: 30 }, (_, i) => <i key={i} className={i < 10 ? 'on' : ''} style={{ ['--d' as string]: `${i * 0.035}s` }} />)}</div>
            <h3>東部文旦約占全臺 1/3</h3><p>集中中秋採收，非產季需要新的體驗留住人。</p>
          </article>
        </div>
        <p className="vh-cite">資料來源：交通部觀光署《2025 年臺灣旅遊狀況調查》；農業部農糧署東區分署（2026）。</p>
      </div>
    </section>

    {/* ═════ 06 PORTALS ═════ */}
    <section className="vh-sec vh-join" id="join" aria-labelledby="join-title">
      <div className="vh-wrap">
        <div className="vh-head">
          <div><div className="vh-idx vh-mono">06 — Choose your side</div><h2 id="join-title" className="vh-split"><Split lines={[['你是哪一種'], ['縱谷人']]} /></h2></div>
          <p className="vh-reveal">同一個平台，三種入口。旅行、接案與地方合作，都在這裡完成。</p>
        </div>
        <div className="vh-portals">
          {portals.map((p) => <Link key={p.cls} className={`vh-portal ${p.cls}`} to={p.to}>
            <div className="vh-bg"><div className="vh-bg-in"><img src={p.image} alt="" loading="lazy" /></div></div>
            {p.badge && <span className="vh-badge" aria-hidden="true"><img src={p.badge} alt="" /></span>}
            <div><span className="vh-mono">{p.kicker}</span><h3 className="vh-role">{p.role}</h3></div>
            <ul>{p.items.map((it) => <li key={it}>{it}</li>)}</ul>
            <div className="vh-go"><span>{p.go}</span><span aria-hidden="true"><ArrowRight size={18} /></span></div>
          </Link>)}
        </div>
      </div>
    </section>

    {/* ═════ KEY VISUAL ═════ */}
    <section className="vh-kv vh-reveal-sec" aria-labelledby="kv-title">
      <div className="vh-kv-bg" aria-hidden="true"><img src="/home/keyvisual.webp" alt="" loading="lazy" /></div>
      <div className="vh-kv-grid">
        <div className="vh-kv-art"><img src="/home/keyvisual.webp" alt="今年聖旦帶我去東海岸 主視覺" loading="lazy" width={900} height={1200} /></div>
        <div className="vh-kv-copy">
          <span className="vh-mono">This Pomelo Christmas</span>
          <h2 id="kv-title" className="vh-split"><Split lines={[['今年聖旦，'], ['讓', { em: '柚子' }, '帶你'], ['去東海岸']]} /></h2>
          <p className="vh-reveal">中秋文旦季、春天柚花季，非產季還有手作與私房導覽。現在預約，木日光文旦驛站見。</p>
          <div className="vh-actions vh-reveal">
            <Link className="vh-btn vh-btn-pomelo vh-magnet" to="/companions">立即找旅伴 <ArrowRight size={17} /></Link>
            <Link className="vh-btn vh-magnet" to="/muri-sunshine">認識木日光文旦驛站</Link>
            <a className="vh-btn vh-btn-ghost vh-magnet" href="https://www.youtube.com/watch?v=T8ADwYrmD3o" target="_blank" rel="noopener noreferrer"><Play size={15} fill="currentColor" /> 平台介紹影片</a>
          </div>
        </div>
      </div>
      <div className="vh-track" ref={trackRef} aria-hidden="true"><img ref={trainRef} src="/home/train.webp" alt="" /></div>
      <p className="vh-legal vh-wrap"><MapPin size={15} /> 所有旅伴、人物照片、體驗、價格和時段皆為展示用示意資料。旅伴服務不包含依法須資格的專業導覽、載客接送或高風險活動。</p>
    </section>
  </div>
}
