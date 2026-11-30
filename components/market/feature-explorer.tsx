'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { groups } from './market'

export function FeatureExplorer() {
  const [active, setActive] = useState(0)
  const feature = groups[active]
  const Icon = feature.icon
  return <section className="explorer" aria-labelledby="explorer-title">
    <div className="section-heading">
      <h2 id="explorer-title">Inside the platform</h2>
      <Link href="/features">All features <ArrowRight size={16}/></Link>
    </div>
    <div className="explorer-layout">
      <div className="feature-options" aria-label="Explore planned features">
        {groups.map(({id,title,icon:OptionIcon}, index) =>
          <button key={id} aria-pressed={index === active} aria-controls="feature-detail" onClick={() => setActive(index)}>
            <OptionIcon size={20}/><span>{title}</span><ArrowRight size={16}/>
          </button>)}
      </div>
      <article id="feature-detail" className="feature-detail" aria-live="polite">
        <div className="feature-emblem" aria-hidden="true"><Icon/></div>
        <div className="feature-text"><h3>{feature.title}</h3><p>{feature.copy}</p>
          <ul>{feature.items.map(item => <li key={item}><Check size={15}/>{item}</li>)}</ul>
          <Link href={'/features#'+feature.id}>Explore this feature <ArrowRight size={16}/></Link>
        </div>
      </article>
    </div>
  </section>
}
