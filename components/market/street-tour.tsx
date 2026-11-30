'use client'

import { createElement, useState } from 'react'
import { Coffee, Map, Store, Truck } from 'lucide-react'
import Script from 'next/script'

const stops = [
  { key: 'street', name: 'Street view', icon: Map, title: 'Meet the neighborhood.', copy: 'Visit the market, look inside the café, or follow the rider on a delivery.' },
  { key: 'market', name: 'Market', icon: Store, title: 'At the market.', copy: 'The morning shift starts with fresh produce, stocked shelves and a counter ready for orders.' },
  { key: 'cafe', name: 'Café', icon: Coffee, title: 'At the corner café.', copy: 'Follow the lunch rush from the first table order to the receipt.' },
  { key: 'rider', name: 'Delivery', icon: Truck, title: 'Out for delivery.', copy: 'Ride along as the scooter carries a packed order through the neighborhood.' },
]

export function StreetTour() {
  const [view, setView] = useState(stops[0])
  return <section className="street-tour" id="street" aria-label="Interactive neighborhood tour">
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
