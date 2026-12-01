'use client'

import { createElement, useState } from 'react'
import { Coffee, Map, Store, Truck } from 'lucide-react'
import Script from 'next/script'

const stops = [
  { key: 'street', name: 'Overview', icon: Map, title: 'A shift in motion.', copy: 'Explore a restaurant order, a shop checkout and a delivery run.' },
  { key: 'market', name: 'Shop POS', icon: Store, title: 'At the shop till.', copy: 'A product crosses the scanner as the cashier builds the basket for checkout.' },
  { key: 'cafe', name: 'Restaurant', icon: Coffee, title: 'On the service pass.', copy: 'A kitchen ticket identifies the table while a plated order moves to the pass for service.' },
  { key: 'rider', name: 'Delivery', icon: Truck, title: 'Dispatch an order.', copy: 'Ride along as the scooter carries a packed order through the neighborhood.' },
]

export function StreetTour() {
  const [view, setView] = useState(stops[0])
  return <section className="street-tour" id="street" aria-label="Interactive RMS and shop operations tour">
    <div className="tour-story">
      <div className="tour-caption" aria-live="polite"><h2>{view.title}</h2><p>{view.copy}</p></div>
      <div className="tour-controls" aria-label="Camera views">{stops.map(stop =>
        <button key={stop.key} aria-pressed={view.key === stop.key} onClick={() => setView(stop)}>
          <stop.icon size={16}/>{stop.name}
        </button>)}</div>
    </div>
    <div className="tour-stage" role="img" aria-label={view.title}>
      {createElement('soqive-market', {'data-view':view.key})}
    </div>
    <Script src="/market/ride.js" type="module"/>
  </section>
}
