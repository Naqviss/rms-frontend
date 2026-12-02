'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { BarChart3, Bike, Check, ChefHat, MapPin, Pause, Play, Receipt, ScanLine, ShoppingBasket, Store } from 'lucide-react'

/**
 * Landing hero: a live, interactive simulation of the Soqive workspace. Four scenes play in turn
 * (sales overview, point of sale, kitchen display, delivery) inside a device frame that tilts
 * with the pointer. Every scene also responds to clicks: add items to the basket, bump kitchen
 * tickets, send the rider to another drop-off. Hovering or interacting pauses the tour; reduced
 * motion shows still scenes and no auto-play.
 *
 * All figures are illustrative marketing content, generated deterministically so server and
 * client render the same first frame.
 */

type SceneKey = 'overview' | 'pos' | 'kitchen' | 'delivery'

const SCENES: { key: SceneKey; name: string; icon: typeof Store; title: string; copy: string; path: string }[] = [
  { key: 'overview', name: 'Overview', icon: BarChart3, title: 'Every branch, live.', copy: 'Sales, orders and guests update the moment a bill is paid — at every branch.', path: 'dashboard' },
  { key: 'pos', name: 'Point of sale', icon: ScanLine, title: 'Ring it up in seconds.', copy: 'Tap or scan items, take cash or card and print the receipt. Try adding an item.', path: 'orders/pos' },
  { key: 'kitchen', name: 'Kitchen', icon: ChefHat, title: 'Tickets that move themselves.', copy: 'Orders reach the right station instantly. Tap a ticket to bump it along.', path: 'orders/kitchen' },
  { key: 'delivery', name: 'Delivery', icon: Bike, title: 'Follow every rider.', copy: 'Assign a rider and watch the route. Tap a drop-off pin to send the next order.', path: 'delivery' },
]

const SCENE_MS = 9000

const MENU = [
  { name: 'Chicken Karahi', price: 1850, img: '/food/desi.png' },
  { name: 'Zinger Burger', price: 650, img: '/food/burgers.png' },
  { name: 'Fajita Pizza', price: 1499, img: '/food/pizza.png' },
  { name: 'Club Sandwich', price: 520, img: '/food/sandwiches.png' },
  { name: 'Mint Margarita', price: 390, img: '/food/beverages.png' },
  { name: 'Gulab Jamun', price: 280, img: '/food/desserts.png' },
]

const rs = (n: number) => `Rs ${Math.round(n).toLocaleString('en-PK')}`

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

/**
 * Demo cursor: during auto-play each scene points at what it is about to do (a product, a ticket,
 * a map pin) and the cursor glides there and clicks, so the tour reads as someone using the app.
 */
type PointFn = (target: Element | null | undefined, click?: boolean) => void
const CursorCtx = createContext<PointFn>(() => {})
/** Point at `target` (and click), then run `then` once the cursor has arrived. */
function useDemo() {
  const point = useContext(CursorCtx)
  return useCallback(
    (target: Element | null | undefined, then?: () => void, click = true) => {
      point(target, click)
      if (then) window.setTimeout(then, target ? 420 : 0)
    },
    [point],
  )
}

/** Runs `fn` every `ms` while `active`. */
function useTick(fn: () => void, ms: number, active: boolean) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => ref.current(), ms)
    return () => window.clearInterval(id)
  }, [ms, active])
}

/** Eases a displayed number towards `value`. */
function useCountUp(value: number, reduced: boolean) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    if (reduced) return setShown(value)
    const start = performance.now()
    const a = from.current
    let raf = 0
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 700)
      const v = a + (value - a) * (1 - Math.pow(1 - t, 3))
      setShown(v)
      from.current = v
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, reduced])
  return shown
}

/* =========================================================== hero shell */

export function LiveHero() {
  const reduced = usePrefersReducedMotion()
  const [index, setIndex] = useState(0)
  const [hovering, setHovering] = useState(false)
  const [paused, setPaused] = useState(false)
  const [progress, setProgress] = useState(0)
  const stageRef = useRef<HTMLDivElement>(null)
  const appRef = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState({ x: 0, y: 0, shown: false, click: 0 })
  const [intro, setIntro] = useState(true)
  const scene = SCENES[index]
  const playing = !reduced && !paused && !hovering

  // Scene timer with a visible progress bar on the active tab.
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const start = performance.now() - progress * SCENE_MS
    const step = (now: number) => {
      const p = (now - start) / SCENE_MS
      if (p >= 1) {
        setProgress(0)
        setIndex((i) => (i + 1) % SCENES.length)
        return
      }
      setProgress(p)
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, index])

  // Entrance: the device rises into place once, then the scenes take over.
  useEffect(() => {
    const id = window.setTimeout(() => setIntro(false), 1900)
    return () => window.clearTimeout(id)
  }, [])

  const point = useCallback<PointFn>(
    (target, click = true) => {
      const app = appRef.current
      if (!app || !target || reduced) return
      const a = app.getBoundingClientRect()
      const r = target.getBoundingClientRect()
      setCursor((c) => ({ x: r.left - a.left + r.width * 0.55, y: r.top - a.top + r.height * 0.6, shown: true, click: click ? c.click + 1 : c.click }))
    },
    [reduced],
  )

  const pick = (i: number) => {
    setIndex(i)
    setProgress(0)
  }

  // Pointer tilt and glare (CSS variables, no re-render).
  const onMove = (e: React.PointerEvent) => {
    if (reduced || e.pointerType === 'touch') return
    const el = stageRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    el.style.setProperty('--ry', `${x * 7}deg`)
    el.style.setProperty('--rx', `${-y * 6}deg`)
    el.style.setProperty('--gx', `${(x + 0.5) * 100}%`)
    el.style.setProperty('--gy', `${(y + 0.5) * 100}%`)
  }
  const onLeave = () => {
    setHovering(false)
    const el = stageRef.current
    if (!el) return
    el.style.setProperty('--ry', '0deg')
    el.style.setProperty('--rx', '0deg')
  }

  return (
    <section className="live-tour" id="street" aria-label="Interactive tour of the Soqive workspace">
      <div
        className={`live-stage${intro && !reduced ? ' intro' : ''}`}
        ref={stageRef}
        onPointerMove={onMove}
        onPointerEnter={() => setHovering(true)}
        onPointerLeave={onLeave}
      >
        <div className="live-float">
        <div className="live-device">
          <div className="live-chrome">
            <span className="dots" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            <span className="url">app.soqive.com/{scene.path}</span>
            <span className="live-pill">
              <i aria-hidden /> Live
            </span>
          </div>
          <div className="live-app" ref={appRef}>
            <aside className="live-rail" aria-hidden>
              <b>S</b>
              {SCENES.map((s, i) => (
                <span key={s.key} className={i === index ? 'on' : undefined}>
                  <s.icon size={15} />
                </span>
              ))}
            </aside>
            <CursorCtx.Provider value={hovering ? () => {} : point}>
              <div className="live-screen" key={scene.key}>
                {scene.key === 'overview' && <OverviewScene reduced={reduced} />}
                {scene.key === 'pos' && <PosScene reduced={reduced} />}
                {scene.key === 'kitchen' && <KitchenScene reduced={reduced} />}
                {scene.key === 'delivery' && <DeliveryScene reduced={reduced} />}
              </div>
            </CursorCtx.Provider>
            {!reduced && (
              <span
                className={`demo-cursor${cursor.shown && !hovering && !intro ? ' on' : ''}`}
                style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}
                aria-hidden
              >
                <svg viewBox="0 0 24 24" width="22" height="22">
                  <path d="M4 2.5 L19.5 13 L12.6 14.2 L16.4 21.3 L13.4 22.6 L9.8 15.6 L4.6 20.3 Z" fill="#1d1416" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
                <i key={cursor.click} className="tap" />
              </span>
            )}
          </div>
          <div className="live-glare" aria-hidden />
        </div>
        </div>
        <Toasts scene={scene.key} reduced={reduced} />
      </div>

      <div className="live-story">
        <div className="live-caption" aria-live="polite">
          <h2>{scene.title}</h2>
          <p>{scene.copy}</p>
        </div>
        <div className="live-controls" role="tablist" aria-label="Workspace tour">
          {SCENES.map((s, i) => (
            <button key={s.key} role="tab" aria-selected={i === index} onClick={() => pick(i)}>
              <s.icon size={15} />
              {s.name}
              {i === index && !reduced && <span className="bar" style={{ transform: `scaleX(${progress})` }} aria-hidden />}
            </button>
          ))}
          {!reduced && (
            <button className="play" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Play tour' : 'Pause tour'}>
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

/* ======================================================== floating toasts */

const TOASTS: Record<SceneKey, { icon: typeof Store; text: string; tone?: 'ok' | 'warn' }[]> = {
  overview: [
    { icon: Check, text: 'Order #1042 paid · Rs 2,450', tone: 'ok' },
    { icon: Store, text: 'DHA branch opened for dinner' },
    { icon: BarChart3, text: 'Sales up 18% vs last Friday', tone: 'ok' },
  ],
  pos: [
    { icon: Receipt, text: 'Receipt sent to WhatsApp', tone: 'ok' },
    { icon: ShoppingBasket, text: 'Basmati rice running low', tone: 'warn' },
  ],
  kitchen: [
    { icon: ChefHat, text: 'Table 7 is ready to serve', tone: 'ok' },
    { icon: ChefHat, text: 'Grill station: 3 in queue' },
  ],
  delivery: [
    { icon: Bike, text: 'Bilal picked up #1048' },
    { icon: Check, text: 'Cash collected · Rs 1,780', tone: 'ok' },
  ],
}

function Toasts({ scene, reduced }: { scene: SceneKey; reduced: boolean }) {
  const [n, setN] = useState(0)
  useEffect(() => setN(0), [scene])
  useTick(() => setN((x) => x + 1), 3000, !reduced)
  const list = TOASTS[scene]
  const t = list[n % list.length]
  return (
    <div className="live-toasts" aria-hidden>
      <div key={`${scene}-${n}`} className={`live-toast ${t.tone ?? ''}`}>
        <t.icon size={14} />
        {t.text}
      </div>
    </div>
  )
}

/* ============================================================== overview */

const FEED = [
  { kind: 'Dine-in · T4', amount: 2450 },
  { kind: 'Takeaway', amount: 890 },
  { kind: 'Delivery', amount: 1780 },
  { kind: 'Foodpanda', amount: 1320 },
  { kind: 'Dine-in · T9', amount: 3640 },
  { kind: 'Website', amount: 1150 },
  { kind: 'Takeaway', amount: 640 },
  { kind: 'Dine-in · T2', amount: 2210 },
]
const BASE_CURVE = [12, 18, 15, 26, 22, 34, 30, 44, 40, 52, 49, 61]

function OverviewScene({ reduced }: { reduced: boolean }) {
  const [count, setCount] = useState(3)
  const demo = useDemo()
  const feedRef = useRef<HTMLUListElement>(null)
  useTick(() => setCount((c) => c + 1), 1600, !reduced)
  useEffect(() => {
    const id = window.setTimeout(() => demo(feedRef.current?.firstElementChild, undefined, false), 350)
    return () => window.clearTimeout(id)
  }, [count, demo])
  const orders = useMemo(() => Array.from({ length: count }, (_, i) => ({ id: 1040 + i, ...FEED[i % FEED.length] })), [count])
  const sales = 186400 + orders.reduce((s, o) => s + o.amount, 0)
  const salesShown = useCountUp(sales, reduced)
  const ordersShown = useCountUp(132 + count, reduced)
  const curve = useMemo(() => BASE_CURVE.map((v, i) => (i === BASE_CURVE.length - 1 ? v + count * 1.6 : v)), [count])
  const max = Math.max(...curve) * 1.1
  const pts = curve.map((v, i) => [(i / (curve.length - 1)) * 300, 92 - (v / max) * 84] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const recent = orders.slice(-4).reverse()

  return (
    <div className="sc-overview">
      <header className="sc-head">
        <div>
          <small>Today · All branches</small>
          <h3>Good evening, Fatima</h3>
        </div>
        <span className="chip">3 branches open</span>
      </header>
      <div className="kpis">
        <div>
          <small>Sales</small>
          <b>{rs(salesShown)}</b>
          <em className="up">+18%</em>
        </div>
        <div>
          <small>Orders</small>
          <b>{Math.round(ordersShown)}</b>
          <em className="up">+9%</em>
        </div>
        <div>
          <small>Avg. ticket</small>
          <b>{rs(sales / (132 + count))}</b>
          <em>steady</em>
        </div>
      </div>
      <div className="split">
        <div className="chart">
          <small>Sales by hour</small>
          <svg viewBox="0 0 300 96" preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient id="lh-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#7a1d3f" stopOpacity=".28" />
                <stop offset="1" stopColor="#7a1d3f" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${line} L300,96 L0,96 Z`} fill="url(#lh-fill)" />
            <path d={line} className="draw" fill="none" stroke="#7a1d3f" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="4" className="pulse-dot" />
          </svg>
        </div>
        <ul className="feed" ref={feedRef}>
          {recent.map((o) => (
            <li key={o.id}>
              <span>
                <b>#{o.id}</b> {o.kind}
              </span>
              <em>{rs(o.amount)}</em>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/* =================================================================== POS */

const POS_SCRIPT = [0, 1, 4, 2, 5, 3]

function PosScene({ reduced }: { reduced: boolean }) {
  const [basket, setBasket] = useState<{ i: number; qty: number }[]>(reduced ? [{ i: 0, qty: 1 }, { i: 4, qty: 2 }] : [])
  const [step, setStep] = useState(0)
  const [scanning, setScanning] = useState<number | null>(null)
  const [paid, setPaid] = useState(false)
  const idleUntil = useRef(0)
  const demo = useDemo()
  const posRef = useRef<HTMLDivElement>(null)

  const add = useCallback((i: number) => {
    setPaid(false)
    setScanning(i)
    setBasket((b) => {
      const hit = b.find((x) => x.i === i)
      return hit ? b.map((x) => (x.i === i ? { ...x, qty: x.qty + 1 } : x)) : [...b, { i, qty: 1 }]
    })
    window.setTimeout(() => setScanning((s) => (s === i ? null : s)), 650)
  }, [])

  useTick(
    () => {
      if (Date.now() < idleUntil.current) return
      if (paid) {
        setPaid(false)
        setBasket([])
        setStep(0)
        return
      }
      if (step >= 4) {
        demo(posRef.current?.querySelector('.charge'), () => setPaid(true))
        return
      }
      const i = POS_SCRIPT[step % POS_SCRIPT.length]
      demo(posRef.current?.querySelector(`[data-i="${i}"]`), () => add(i))
      setStep((s) => s + 1)
    },
    1300,
    !reduced,
  )

  const subtotal = basket.reduce((s, x) => s + MENU[x.i].price * x.qty, 0)
  const tax = subtotal * 0.16
  const total = subtotal + tax
  const totalShown = useCountUp(total, reduced)

  return (
    <div className="sc-pos" ref={posRef}>
      <div className="grid">
        {MENU.map((m, i) => (
          <button
            key={m.name}
            data-i={i}
            className={scanning === i ? 'scan' : undefined}
            onClick={() => {
              idleUntil.current = Date.now() + 6000
              add(i)
            }}
          >
            <img src={m.img} alt="" />
            <span>{m.name}</span>
            <b>{rs(m.price)}</b>
          </button>
        ))}
      </div>
      <div className={`ticket ${paid ? 'paid' : ''}`}>
        <div className="t-head">
          <b>Counter 1</b>
          <small>Order #20{31 + step}</small>
        </div>
        <ul>
          {basket.length === 0 && <li className="empty">Tap an item to start a sale</li>}
          {basket.map((x) => (
            <li key={x.i}>
              <span>
                {x.qty} × {MENU[x.i].name}
              </span>
              <em>{rs(MENU[x.i].price * x.qty)}</em>
            </li>
          ))}
        </ul>
        <div className="sum">
          <span>Subtotal</span>
          <em>{rs(subtotal)}</em>
          <span>GST 16%</span>
          <em>{rs(tax)}</em>
          <span className="tot">Total</span>
          <em className="tot">{rs(totalShown)}</em>
        </div>
        <button
          className="charge"
          disabled={!basket.length}
          onClick={() => {
            idleUntil.current = Date.now() + 4000
            setPaid(true)
          }}
        >
          {paid ? (
            <>
              <Check size={14} /> Paid · receipt printed
            </>
          ) : (
            <>Charge {rs(totalShown)}</>
          )}
        </button>
        {paid && (
          <div className="receipt" aria-hidden>
            <b>Soqive Café</b>
            {basket.map((x) => (
              <span key={x.i}>
                {x.qty} {MENU[x.i].name}
              </span>
            ))}
            <i>Thank you!</i>
          </div>
        )}
      </div>
    </div>
  )
}

/* =============================================================== kitchen */

interface Ticket {
  id: number
  table: string
  items: string[]
  stage: 0 | 1 | 2
  age: number
}

const TICKET_SEED: Ticket[] = [
  { id: 1051, table: 'T7', items: ['2 Chicken Karahi', '4 Naan'], stage: 1, age: 9 },
  { id: 1052, table: 'Takeaway', items: ['1 Zinger Burger', '1 Fries'], stage: 0, age: 3 },
  { id: 1049, table: 'T3', items: ['1 Fajita Pizza'], stage: 2, age: 14 },
  { id: 1053, table: 'T11', items: ['3 Club Sandwich', '3 Margarita'], stage: 0, age: 1 },
]
const NEW_TICKETS = [
  { table: 'Delivery', items: ['2 Zinger Burger'] },
  { table: 'T5', items: ['1 Karahi', '2 Raita'] },
  { table: 'T8', items: ['2 Gulab Jamun', '2 Chai'] },
  { table: 'Foodpanda', items: ['1 Fajita Pizza', '1 Coke'] },
]
const COLS = ['New', 'Preparing', 'Ready'] as const

function KitchenScene({ reduced }: { reduced: boolean }) {
  const [tickets, setTickets] = useState<Ticket[]>(TICKET_SEED)
  const demo = useDemo()
  const boardRef = useRef<HTMLDivElement>(null)
  const [bumped, setBumped] = useState<number | null>(null)
  const next = useRef(0)

  const advance = useCallback((id: number) => {
    setBumped(id)
    setTickets((ts) => {
      const t = ts.find((x) => x.id === id)
      if (!t) return ts
      if (t.stage === 2) {
        const n = NEW_TICKETS[next.current++ % NEW_TICKETS.length]
        const maxId = Math.max(...ts.map((x) => x.id))
        return [...ts.filter((x) => x.id !== id), { id: maxId + 1, ...n, stage: 0, age: 0 }]
      }
      return ts.map((x) => (x.id === id ? { ...x, stage: (x.stage + 1) as Ticket['stage'] } : x))
    })
  }, [])

  // One tick = 30 kitchen seconds; the most advanced, oldest ticket moves on every third tick.
  const ticks = useRef(0)
  const current = useRef(tickets)
  current.current = tickets
  useTick(
    () => {
      ticks.current++
      if (ticks.current % 3 === 0) {
        // Rotate Ready → New → Preparing so every column keeps moving.
        const order = [[2, 0, 1], [0, 1, 2], [1, 2, 0]][(ticks.current / 3) % 3]
        for (const stage of order) {
          const oldest = current.current.filter((t) => t.stage === stage).sort((a, b) => b.age - a.age)[0]
          if (oldest && (stage !== 2 || current.current.filter((t) => t.stage === 2).length > 1 || ticks.current % 6 === 0)) {
            const id = oldest.id
            demo(boardRef.current?.querySelector(`[data-id="${id}"]`), () => advance(id))
            break
          }
        }
      }
      setTickets((ts) => ts.map((t) => ({ ...t, age: t.age + 0.5 })))
    },
    900,
    !reduced,
  )

  return (
    <div className="sc-kitchen" ref={boardRef}>
      {COLS.map((col, stage) => {
        const list = tickets.filter((t) => t.stage === stage)
        return (
          <section key={col}>
            <h4>
              {col} <i>{list.length}</i>
            </h4>
            {list.map((t) => (
              <button
                key={t.id}
                data-id={t.id}
                className={`kt ${bumped === t.id ? 'in' : ''} ${t.age >= 12 ? 'late' : t.age >= 8 ? 'warm' : ''}`}
                onClick={() => advance(t.id)}
                aria-label={`Ticket ${t.id}, ${t.table}: move on`}
              >
                <span className="kt-head">
                  <b>{t.table}</b>
                  <time>{Math.floor(t.age)}m</time>
                </span>
                {t.items.map((it) => (
                  <span key={it} className="kt-line">
                    {it}
                  </span>
                ))}
                <span className="kt-foot">#{t.id} · {stage === 2 ? 'Serve' : stage === 1 ? 'Mark ready' : 'Start'}</span>
              </button>
            ))}
          </section>
        )
      })}
    </div>
  )
}

/* ============================================================== delivery */

const DROPS = [
  { name: 'Gulberg III', d: 'M70,232 L70,176 L190,176 L190,96 L330,96 L330,60 L402,60', x: 402, y: 60, cod: 1780 },
  { name: 'Model Town', d: 'M70,232 L150,232 L150,250 L300,250 L300,212 L418,212', x: 418, y: 212, cod: 2340 },
  { name: 'Garden Town', d: 'M70,232 L70,176 L250,176 L250,136 L250,128 L236,128', x: 236, y: 128, cod: 960 },
]

function DeliveryScene({ reduced }: { reduced: boolean }) {
  const [drop, setDrop] = useState(0)
  const demo = useDemo()
  const mapRef = useRef<SVGSVGElement>(null)
  const [p, setP] = useState(reduced ? 0.55 : 0)
  const [len, setLen] = useState(0)
  const pathRef = useRef<SVGPathElement>(null)
  const [pos, setPos] = useState({ x: 70, y: 232, a: 0 })

  const progress = useRef(0)
  useEffect(() => {
    setLen(pathRef.current?.getTotalLength() ?? 0)
    progress.current = reduced ? 0.55 : 0
    setP(progress.current)
  }, [drop, reduced])

  // Rider progress: ~8 s per run, a short stop at the door, then the next drop-off.
  useEffect(() => {
    if (reduced) return
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = now - last
      last = now
      progress.current = Math.min(1.25, progress.current + dt / 8000)
      setP(progress.current)
      if (progress.current >= 1.25) {
        const next = (drop + 1) % DROPS.length
        demo(mapRef.current?.querySelector(`[data-pin="${next}"]`), () => setDrop(next))
        return
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [drop, reduced, demo])

  useEffect(() => {
    const path = pathRef.current
    if (!path || !len) return
    const at = Math.min(1, p) * len
    const a = path.getPointAtLength(at)
    const b = path.getPointAtLength(Math.min(len, at + 2))
    setPos({ x: a.x, y: a.y, a: Math.atan2(b.y - a.y, b.x - a.x) })
  }, [p, len])

  const target = DROPS[drop]
  const arrived = p >= 1
  const eta = Math.max(0, Math.ceil((1 - Math.min(1, p)) * 14))
  const stage = arrived ? 2 : p > 0.08 ? 1 : 0

  return (
    <div className="sc-delivery">
      <svg viewBox="0 0 480 290" className="map" aria-hidden ref={mapRef}>
        <rect x="-240" y="-240" width="960" height="770" fill="#f3ece4" />
        <rect x="-150" y="20" width="110" height="60" rx="8" fill="#d9e6cf" />
        <rect x="500" y="250" width="90" height="70" rx="8" fill="#d9e6cf" />
        <rect x="200" y="196" width="80" height="40" rx="6" fill="#d9e6cf" />
        <rect x="348" y="110" width="104" height="72" rx="8" fill="#d9e6cf" />
        <path d="M-240,270 C-80,284 120,262 260,276 S420,262 720,272 L720,530 L-240,530 Z" fill="#cfe0ea" />
        {[-40, 0, 24, 60, 96, 128, 176, 212, 232, 250, 330, 370].map((y) => (
          <line key={`h${y}`} x1="-240" x2="720" y1={y} y2={y} stroke="#fff" strokeWidth={y % 3 ? 7 : 4} />
        ))}
        {[-130, -60, 10, 70, 150, 190, 250, 300, 330, 402, 418, 470, 540, 610].map((x) => (
          <line key={`v${x}`} y1="-240" y2="530" x1={x} x2={x} stroke="#fff" strokeWidth={x % 2 ? 4 : 7} />
        ))}
        <path ref={pathRef} d={target.d} fill="none" stroke="#7a1d3f" strokeOpacity=".22" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <path
          d={target.d}
          fill="none"
          stroke="#7a1d3f"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={len || 1}
          strokeDashoffset={(len || 1) * (1 - Math.min(1, p))}
        />
        <g transform="translate(70 232)">
          <circle r="11" fill="#481329" />
          <text y="4" textAnchor="middle" fontSize="11" fill="#fff" fontWeight="700">S</text>
        </g>
        {DROPS.map((d, i) => (
          <g
            key={d.name}
            data-pin={i}
            transform={`translate(${d.x} ${d.y})`}
            className={`pin ${i === drop ? 'on' : ''}`}
            onClick={() => i !== drop && setDrop(i)}
            role="button"
            aria-label={`Send rider to ${d.name}`}
          >
            <circle r={i === drop ? 14 : 10} className="halo" />
            <circle r="6" />
          </g>
        ))}
        <g transform={`translate(${pos.x} ${pos.y})`} className="rider">
          <circle r="13" fill="#fff" stroke="#7a1d3f" strokeWidth="2.5" />
          <g transform={`rotate(${(pos.a * 180) / Math.PI})`}>
            <path d="M-6,-4 L7,0 L-6,4 Z" fill="#7a1d3f" />
          </g>
        </g>
      </svg>
      <div className="d-card">
        <div className="d-who">
          <span className="ava">BA</span>
          <div>
            <b>Bilal Ahmed</b>
            <small>Honda CD70 · LEB-4471</small>
          </div>
        </div>
        <div className="d-eta">
          <MapPin size={14} />
          <span>{target.name}</span>
          <b>{arrived ? 'Delivered' : `${eta} min`}</b>
        </div>
        <ol className="d-steps">
          {['Picked up', 'On the way', 'Delivered'].map((s, i) => (
            <li key={s} className={i <= stage ? 'done' : undefined}>
              {s}
            </li>
          ))}
        </ol>
        <div className="d-cod">
          <span>Cash on delivery</span>
          <b>{rs(target.cod)}</b>
        </div>
      </div>
    </div>
  )
}
