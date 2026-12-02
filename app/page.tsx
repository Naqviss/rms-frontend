import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Utensils, Store, Building2 } from 'lucide-react'
import { LiveHero } from '@/components/market/live-hero'
import { StreetTour } from '@/components/market/street-tour'
import { Header, Footer, productAreas } from '@/components/market/market'
import './market.css'
import './landing.css'

export const metadata = {
  title: { absolute: 'Soqive | Restaurant & Shop Management System' },
  description: 'Orders, stock, reservations and deliveries for shops and restaurants, in one place.',
}

const areaIcons = [Utensils, Store, Building2]

const faqs = [
  ['Who is Soqive for?', 'Restaurants, cafés, shops and markets, from a single counter to a group with several branches.'],
  ['What can I manage with it?', 'Menus, orders and point of sale, table reservations, inventory and vendors, customers and promotions, delivery orders, taxes and financial reports.'],
  ['Can I run more than one branch?', 'Yes. Each business is a workspace with its own branches, employees and role-based permissions.'],
  ['Is there a public page for my customers?', 'Yes. The storefront shows your menu, contact details and opening information.'],
  ['Which languages are supported?', 'The workspace works in English and Urdu.'],
  ['How do I get started?', 'Sign in to your workspace, or visit the storefront to see what your customers will see.'],
]

export default function Home() {
  return <main className="market landing" dir="ltr">
    <Header/>
    <div className="operator-hero">
      <section className="landing-intro">
        <h1>Restaurant &amp; shop <em>management.</em></h1>
        <p className="lede">Take a table order, ring up a basket and review branch sales. Soqive brings the restaurant floor, shop counter and back office into one workspace.</p>
        <div className="landing-actions">
          <Link className="solid-link" href="/login">Open workspace <ArrowUpRight size={17}/></Link>
          <Link className="text-link" href="#features">Compare workflows <ArrowRight size={16}/></Link>
        </div>
      </section>
      <LiveHero/>
    </div>
    <StreetTour/>
    <section className="site-section" id="features">
      <div className="section-intro"><h2>Choose your <em>workspace.</em></h2></div>
      <div className="operation-grid">{productAreas.map((area,index)=>{
        const Icon=areaIcons[index]
        return <article key={area.id} className={'operation-card '+['counter-card','stock-card','dispatch-card'][index]}>
          <Icon size={32}/><h3>{area.title}</h3><p>{area.description}</p>
          <Link href={'/features#'+area.id}>See management tools <ArrowRight size={15}/></Link>
        </article>
      })}</div>
    </section>
    <section className="site-section faq" id="faq">
      <div className="section-intro"><p className="eyebrow">FAQ</p><h2>Common <em>questions.</em></h2></div>
      <div className="faq-list">
        {faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      </div>
    </section>

    <section className="cta-band">
      <div><h2>Open your <em>workspace.</em></h2><p>Sign in to manage your next shift.</p></div>
      <div className="landing-actions"><Link className="solid-link" href="/login">Sign in <ArrowUpRight size={17}/></Link><Link className="text-link" href="/store">Customer storefront <ArrowRight size={16}/></Link></div>
    </section>
    <Footer/>
  </main>
}
