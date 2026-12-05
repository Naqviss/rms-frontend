import Link from 'next/link'
import { companyPages } from '@/lib/public-site'
import { Store, ArrowUpRight, Utensils, Boxes, ChartNoAxesCombined, Users, Truck, Menu, Barcode } from 'lucide-react'
export const groups = [
  {id:'retail',title:'Shop checkout',icon:Barcode,copy:'Ring up purchases, apply discounts and give customers a receipt.',items:['Counter sales','Discounts and payments','Customer receipts']},
  {id:'branches',title:'Branches & staff',icon:Store,copy:'Manage your locations and control what staff can access.',items:['Business and branch settings','Employee roles and permissions','Subscriptions and workspace settings']},
  {id:'dining',title:'Restaurant operations',icon:Utensils,copy:'Take dine-in and takeaway orders and track them on the kitchen display.',items:['Menus and item availability','Kitchen orders and table service','Table reservations']},
  {id:'stock',title:'Inventory & purchasing',icon:Boxes,copy:'Track ingredients and retail products, and order from suppliers.',items:['Stock movements','Inventory adjustments','Suppliers and purchase orders']},
  {id:'reports',title:'Sales & reports',icon:ChartNoAxesCombined,copy:'Review sales, record expenses and close out the day.',items:['Sales reports and expenses','Tax configuration','Payments and receipts']},
  {id:'loyalty',title:'Customers & loyalty',icon:Users,copy:'Keep customer records and run offers for repeat customers.',items:['Customer profiles','Discounts and promotions','Customer notifications']},
  {id:'delivery',title:'Order delivery',icon:Truck,copy:'Assign riders to delivery orders and follow each order’s status.',items:['Delivery management','Order status tracking','Delivery notifications']}
]
export const productAreas = [
  {id:'restaurants', title:'Restaurant management', description:'Manage menus, table bookings and kitchen orders for dine-in, takeaway and delivery.', modules:['dining','delivery']},
  {id:'shops', title:'Shop management', description:'Sell at the counter, manage products and keep track of what’s in stock.', modules:['retail','stock']},
  {id:'office', title:'Business management', description:'Manage branches, staff access, customer loyalty and finances.', modules:['branches','loyalty','reports']},
]
const nav=[['Restaurants','/features#restaurants'],['Shops','/features#shops'],['Business management','/features#office'],['Pricing','/#pricing'],['FAQ','/#faq']] as const
export function Header(){return <header className="market-head site-head"><Link className="wordmark" href="/"><img src="/market/soqive.svg" alt="Soqive" width="144" height="54"/></Link><nav className="site-nav" aria-label="Main">{nav.map(([l,h])=><Link key={h} href={h}>{l}</Link>)}</nav><div className="head-cta"><Link className="head-solid" href="/login">Sign in <ArrowUpRight size={16}/></Link></div><details className="mobile-menu"><summary aria-label="Menu"><Menu size={22}/></summary><div>{nav.map(([l,h])=><Link key={h} href={h}>{l}</Link>)}<Link href="/login">Sign in</Link></div></details></header>}
function CompanyLinks() {
  return (
    <nav aria-label="Company">
      <h3>Company</h3>
      {companyPages.map(({ href, label }) => <Link key={href} href={href}>{label}</Link>)}
    </nav>
  )
}

export function Footer(){return <footer className="site-footer"><div className="footer-top"><div className="footer-brand"><img src="/market/soqive.svg" alt="Soqive" width="130" height="49"/><p>Manage sales, stock and staff across your restaurants or shops.</p></div><nav aria-label="Product"><h3>Product</h3><Link href="/features">All features</Link>{groups.slice(0,4).map(g=><Link key={g.id} href={`/features#${g.id}`}>{g.title}</Link>)}</nav><nav aria-label="Explore"><h3>Explore</h3><Link href="/#features">Management tools</Link><Link href="/#how-it-works">How it works</Link><Link href="/#pricing">Pricing</Link><Link href="/#street">Product tour</Link><Link href="/#street-3d">Street tour</Link><Link href="/#faq">FAQ</Link></nav><nav aria-label="Account"><h3>Account</h3><Link href="/login">Sign in</Link></nav><CompanyLinks /></div><div className="footer-bottom"><span>© {new Date().getFullYear()} Soqive. All rights reserved.</span></div></footer>}
