import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Building2, Printer, ShieldCheck, Store, Utensils } from 'lucide-react'
import { LiveHero } from '@/components/market/live-hero'
import { StreetTour } from '@/components/market/street-tour'
import { Header, Footer, productAreas } from '@/components/market/market'
import { supportEmail } from '@/lib/public-site'
import './market.css'
import './landing.css'

export const metadata = {
  title: { absolute: 'Soqive | Restaurant & Shop Management System' },
  description: 'Run your restaurant or shop with Soqive. Manage sales, orders, stock and staff across all your locations.',
}

const areaIcons = [Utensils, Store, Building2]
const demoEmail = `mailto:${supportEmail}?subject=${encodeURIComponent('Soqive live demo request')}`

const setupSteps = [
  { title: 'Create your workspace', description: 'Sign up, verify your email, and enter your business details. Your free trial starts after setup.' },
  { title: 'Set up your first location', description: 'Add the products or menu items you sell. Give staff access to the tools they need and add branches as you need them.' },
  { title: 'Run a shift and review it', description: 'Take orders or ring up sales. At closing, review transactions and check what needs to be restocked.' },
]

const businessBenefits: Record<string, string> = {
  restaurants: 'See which orders the kitchen is working on and follow deliveries after they leave.',
  shops: 'Keep checkout moving and decide what to reorder using your sales and stock records.',
  office: 'Review sales and expenses by location and give each team the access it needs.',
}

const faqs = [
  ['Who is Soqive for?', 'Soqive is for restaurants, cafés, retail shops and markets with one or more locations.'],
  ['What can I manage with it?', 'Both restaurants and shops can use the point of sale, track inventory, manage suppliers and review sales. Restaurants can also manage menus, table reservations and kitchen orders.'],
  ['Can I run more than one branch?', 'Yes. Manage your branches from one workspace and control what each staff member can access.'],
  ['Is there a public page for my customers?', 'Yes. Customers can visit your storefront to see what you offer, check opening hours and find your contact details.'],
  ['Which languages are supported?', 'The workspace works in English and Urdu.'],
  ['Is there a free trial?', 'Yes. Create a workspace and complete setup to start your free trial. Ask us about subscription options if you need specific branch, staff, or device limits.'],
  ['Can I use Soqive on a tablet?', 'You can open the web workspace in a tablet browser. If you plan to use a tablet at checkout with a printer or scanner, ask us about your specific hardware before setting up the counter.'],
  ['Can I work without internet?', 'Use an internet connection for the web workspace. Offline POS depends on your registered device and subscription. Ask us what will keep working in your setup during an outage.'],
  ['Can I move my existing inventory into Soqive?', 'You can add products and stock records in your workspace. If you have an existing spreadsheet or are moving from another system, contact us with the file format and approximate number of products to check your migration options.'],
  ['Where can I get help setting up?', 'Use Contact Us to ask about setup, hardware, or staff access. Tell us what you sell, how many locations you have, and what you want to set up first.'],
]

export default function Home() {
  return <main className="market landing" dir="ltr">
    <Header/>
    <div className="operator-hero">
      <section className="landing-intro">
        <h1>Run your business <em>from one workspace</em></h1>
        <p className="lede">Soqive brings sales, orders, inventory, and staff together for restaurants and retail shops. Run today’s shift and keep track of what’s happening across your locations.</p>
        <div className="landing-actions">
          <Link className="solid-link" href="/signup">Sign up for free <ArrowUpRight size={17} aria-hidden="true" /></Link>
          <a className="text-link" href={demoEmail}>Request a live demo <ArrowRight size={16} aria-hidden="true" /></a>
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
          <Icon size={32}/><h3>{area.title}</h3><p>{businessBenefits[area.id] ?? area.description}</p>
          <Link href={'/features#'+area.id}>View features <ArrowRight size={15}/></Link>
        </article>
      })}</div>
    </section>
    <section className="site-section" id="how-it-works" aria-labelledby="setup-heading">
      <div className="section-intro"><h2 id="setup-heading">From signup to <em>your first sale</em></h2></div>
      <ol className="landing-steps">
        {setupSteps.map(({ title, description }, index) => (
          <li key={title}>
            <span className="landing-step-number" aria-hidden="true">{index + 1}</span>
            <h3>{title}</h3>
            <p>{description}</p>
          </li>
        ))}
      </ol>
    </section>

    <section className="site-section" id="integrations" aria-labelledby="setup-tools-heading">
      <div className="section-intro"><h2 id="setup-tools-heading">Set up your <em>counter and team</em></h2></div>
      <div className="landing-setup-grid">
        <article>
          <Printer size={26} aria-hidden="true" />
          <h3>POS hardware</h3>
          <p>Configure receipt, kitchen, and label printers, and register stations that use barcode scanners or cash drawers. Share your device models with us to check compatibility before setup.</p>
          <Link href="/contact">Ask about your hardware <ArrowRight size={16} aria-hidden="true" /></Link>
        </article>
        <article>
          <ShieldCheck size={26} aria-hidden="true" />
          <h3>Account and workspace access</h3>
          <p>Verify your email when creating a workspace. Use staff roles and permissions to control who can access sales, settings, and branch operations.</p>
          <Link href="/privacy">Read our Privacy Policy <ArrowRight size={16} aria-hidden="true" /></Link>
        </article>
      </div>
    </section>

    <section className="site-section landing-pricing" id="pricing" aria-labelledby="pricing-heading">
      <div>
        <h2 id="pricing-heading">Start with a free trial</h2>
        <p>Your trial begins when you finish workspace setup. If you’re comparing subscription options, tell us how many branches, staff accounts, and checkout devices you need so we can help you find the right plan.</p>
      </div>
      <div className="landing-actions">
        <Link className="solid-link" href="/signup">Sign up for free <ArrowUpRight size={17} aria-hidden="true" /></Link>
        <Link className="text-link" href="/contact">Ask about pricing <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
    </section>

    <section className="site-section faq" id="faq">
      <div className="section-intro"><h2>Common <em>questions</em></h2></div>
      <div className="faq-list">
        {faqs.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      </div>
    </section>

    <section className="cta-band">
      <div><h2>Get started with <em>Soqive</em></h2><p>Set up a workspace for your restaurant or shop.</p></div>
      <div className="landing-actions"><Link className="solid-link" href="/signup">Sign up for free <ArrowUpRight size={17} aria-hidden="true" /></Link><Link className="text-link" href="/login">Sign in <ArrowRight size={16}/></Link></div>
    </section>
    <Footer/>
  </main>
}
