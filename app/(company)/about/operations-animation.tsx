'use client'

import { createElement, useState } from 'react'
import Script from 'next/script'
import { Boxes, ChartNoAxesCombined, ReceiptText } from 'lucide-react'

const steps = [
  { name: 'Record a sale', icon: ReceiptText, copy: 'Start with a sale at the counter and a receipt the team can look up later.' },
  { name: 'Review inventory', icon: Boxes, copy: 'Check the stock count and recent movements before deciding what to reorder.' },
  { name: 'Close the day', icon: ChartNoAxesCombined, copy: 'Review sales and expenses so the next shift has a clear record of the day.' },
]

export function OperationsAnimation() {
  const [active, setActive] = useState(0)

  return (
    <section className="about-workflow" aria-labelledby="about-workflow-title">
      <div className="about-workflow-copy">
        <h2 id="about-workflow-title">A shift in three steps</h2>
        <p className="about-workflow-description" aria-live="polite">{steps[active].copy}</p>
        <div className="about-workflow-controls" role="group" aria-label="Shift steps">
          {steps.map(({ icon: Icon, name }, index) => (
            <button key={name} type="button" aria-pressed={active === index} onClick={() => setActive(index)}>
              <Icon aria-hidden="true" size={18} />
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="about-workflow-visual" aria-hidden="true">
        <div className="about-workflow-fallback">
          {steps.map(({ icon: Icon, name }, index) => (
            <span key={name} data-active={active === index}><Icon size={32} /></span>
          ))}
        </div>
        {createElement('soqive-shift-scene', { 'data-step': active })}
      </div>
      <Script src="/about/shift-scene.js" type="module" />
    </section>
  )
}
