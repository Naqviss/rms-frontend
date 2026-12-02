'use client'

import { createElement, useEffect, useRef, useState } from 'react'
import { Coffee, Map, MousePointerClick, Store, Truck } from 'lucide-react'
import Script from 'next/script'

const stops = [
  { key: 'street', name: 'Overview', icon: Map, title: 'A shift in motion.', copy: 'Shoppers pay at the mart, plates reach the restaurant pass and the rider pulls up for a pickup.' },
  { key: 'market', name: 'Mart POS', icon: Store, title: 'At the mart till.', copy: 'Items scan onto the screen, the card is approved and the receipt prints.' },
  { key: 'cafe', name: 'Restaurant', icon: Coffee, title: 'On the service pass.', copy: 'A kitchen ticket names the table while a plated order moves to the pass and guests eat on the terrace.' },
  { key: 'rider', name: 'Delivery', icon: Truck, title: 'Dispatch an order.', copy: 'Ride along as the scooter brakes at the restaurant, collects the order and heads out.' },
]

/**
 * The 3D street (three.js, public/market/ride.js): a shop, a café and a delivery scooter.
 * Move the pointer to swing the camera; click a building or the scooter to fly there.
 */
export function StreetTour() {
  const [view, setView] = useState(stops[0])
  const stage = useRef<HTMLElement>(null)

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onPick = (e: Event) => {
      const key = (e as CustomEvent<string>).detail
      setView(stops.find((s) => s.key === key) ?? stops[0])
    }
    el.addEventListener('tourpick', onPick)
    return () => el.removeEventListener('tourpick', onPick)
  }, [])

  return (
    <section className="street-tour" id="street-3d" aria-label="3D street of a shop, a café and a delivery rider">
      <div className="tour-story">
        <p className="eyebrow">Take a walk</p>
        <div className="tour-caption" aria-live="polite">
          <h2>{view.title}</h2>
          <p>{view.copy}</p>
        </div>
        <div className="tour-controls" aria-label="Camera views">
          {stops.map((stop) => (
            <button key={stop.key} aria-pressed={view.key === stop.key} onClick={() => setView(stop)}>
              <stop.icon size={16} />
              {stop.name}
            </button>
          ))}
        </div>
        <p className="tour-hint">
          <MousePointerClick size={14} aria-hidden /> Move to look around · click a building to zoom in
        </p>
      </div>
      <div className="tour-stage" role="img" aria-label={view.title}>
        {createElement('soqive-market', { 'data-view': view.key, ref: stage })}
      </div>
      <Script src="/market/ride.js" type="module" />
    </section>
  )
}
