import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Boxes, ReceiptText, Truck } from 'lucide-react'
import { StreetTour } from '@/components/market/street-tour'
import { Header } from '@/components/market/market'
import './market.css'
import './landing.css'

export const metadata = {
  title: { absolute: 'Soqive | From counter to doorstep' },
  description: 'Explore Soqive’s neighborhood of shops, cafés and deliveries, and discover the tools behind each order.',
}

export default function Home() {
  return <main className="market landing" dir="ltr">
    <Header/>
    <section className="landing-intro">
      <h1>From counter <em>to doorstep.</em></h1>
      <p>One place for the orders, stock and deliveries that keep your shop or restaurant moving.</p>
      <div className="landing-actions">
        <Link className="solid-link" href="/store">Visit the storefront <ArrowUpRight size={17}/></Link>
        <Link className="text-link" href="/features">Explore features <ArrowRight size={16}/></Link>
      </div>
    </section>
    <StreetTour/>
    <section className="operation-section">
      <h2>Behind every <em>order.</em></h2>
      <div className="operation-grid">
        <article className="operation-card stock-card">
          <div className="sample stock-sample" aria-hidden="true">
            <div className="stock-heading"><Boxes size={16}/> Produce inventory</div>
            {['Tomatoes','Seasonal fruit','Fresh greens'].map((item,i)=><div key={item} className="stock-line"><span>{item}</span><i style={{width:[68,48,84][i]}}/></div>)}
          </div>
          <h3>Stock the shelves</h3><p>Keep ingredient counts and vendor purchases together so the team can plan its next order.</p>
          <Link href="/features#stock">Explore inventory <ArrowRight size={15}/></Link>
        </article>
        <article className="operation-card counter-card">
          <div className="sample ticket-sample" aria-hidden="true"><ReceiptText size={18}/><b>Corner Café</b><span>Table 04</span><div>Flat white <strong>× 2</strong></div><div>Butter croissant <strong>× 1</strong></div></div>
          <h3>Run the counter</h3><p>Connect table reservations, menus and receipts so each shift can follow the order from start to finish.</p>
          <Link href="/features#dining">Explore dining <ArrowRight size={15}/></Link>
        </article>
        <article className="operation-card dispatch-card">
          <div className="sample route-sample" aria-hidden="true"><div className="route-line"><i/><Truck/><i/></div><div className="route-labels"><span>Shop</span><span>Doorstep</span></div></div>
          <h3>Send it out</h3><p>Coordinate delivery orders and keep customers informed as their meals make their way home.</p>
          <Link href="/features#delivery">Explore delivery <ArrowRight size={15}/></Link>
        </article>
      </div>
    </section>
    <footer className="landing-footer"><div><h2>Take a seat at <em>the counter.</em></h2><p>Visit the public storefront or sign in to your workspace.</p></div><div className="landing-actions"><Link className="solid-link" href="/store">Visit storefront <ArrowUpRight size={17}/></Link><Link className="text-link" href="/login">Sign in <ArrowRight size={16}/></Link></div></footer>
  </main>
}
