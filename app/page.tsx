import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Utensils, Store, Building2 } from 'lucide-react'
import { LiveHero } from '@/components/market/live-hero'
import { StreetTour } from '@/components/market/street-tour'
import { Header, Footer, productAreas } from '@/components/market/market'
import './market.css'
import './landing.css'

export const metadata = {
  title: { absolute: 'Soqive | Restaurant & Shop Management System' },
  description: 'Run your restaurant or shop with Soqive. Manage sales, orders, stock and staff across all your locations.',
}

const areaIcons = [Utensils, Store, Building2]

const faqs = [
  ['Who is Soqive for?', 'Soqive is for restaurants, cafés, retail shops and markets with one or more locations.'],
  ['What can I manage with it?', 'Both restaurants and shops can use the point of sale, track inventory, manage suppliers and review sales. Restaurants can also manage menus, table reservations and kitchen orders.'],
  ['Can I run more than one branch?', 'Yes. Manage your branches from one workspace and control what each staff member can access.'],
  ['Is there a public page for my customers?', 'Yes. Customers can visit your storefront to see what you offer, check opening hours and find your contact details.'],
  ['Which languages are supported?', 'The workspace works in English and Urdu.'],
  ['How do I get started?', 'Create a workspace for your business. If your team already uses Soqive, sign in with the workspace address they shared with you.'],
]

export default function Home() {
  return <main className="market landing" dir="ltr">
    <Header/>
    <div className="operator-hero">
      <section className="landing-intro">
        <h1>Run your restaurant <em>or shop</em></h1>
        <p className="lede">Take orders, check out customers and keep track of stock. With Soqive, you can manage the day-to-day work at one location or across several.</p>
        <div className="landing-actions">
          <Link className="solid-link" href="/login">Sign in <ArrowUpRight size={17}/></Link>
          <Link className="text-link" href="#features">Explore features <ArrowRight size={16}/></Link>
        </div>
      </section>
      <LiveHero/>
    </div>
    <StreetTour/>
    <section className="site-section" id="features">
      <div className="section-intro"><h2>Tools for your <em>business</em></h2></div>
      <div className="operation-grid">{productAreas.map((area,index)=>{
        const Icon=areaIcons[index]
        return <article key={area.id} className={'operation-card '+['counter-card','stock-card','dispatch-card'][index]}>
          <Icon size={32}/><h3>{area.title}</h3><p>{area.description}</p>
          <Link href={'/features#'+area.id}>View features <ArrowRight size={15}/></Link>
        </article>
      })}</div>
    </section>
    <section className="site-section faq" id="faq">
      <div className="section-intro"><h2>Common <em>questions</em></h2></div>
      <div className="faq-list">
        {faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      </div>
    </section>

    <section className="cta-band">
      <div><h2>Get started with <em>Soqive</em></h2><p>Set up a workspace for your restaurant or shop.</p></div>
      <div className="landing-actions"><Link className="solid-link" href="/signup">Create a workspace <ArrowUpRight size={17}/></Link><Link className="text-link" href="/login">Sign in <ArrowRight size={16}/></Link></div>
    </section>
    <Footer/>
  </main>
}
