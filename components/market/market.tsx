import Link from 'next/link'
import { Store, ArrowUpRight, Utensils, Boxes, ChartNoAxesCombined, Users, Truck } from 'lucide-react'
export const groups = [
  {id:'branches',title:'Multi-store management',icon:Store,copy:'Organize locations, teams and access across your business.',items:['Tenant and branch settings','Employee roles and permissions','Subscriptions and workspace settings']},
  {id:'dining',title:'Restaurant operations',icon:Utensils,copy:'Connect the dining room, kitchen and counter throughout service.',items:['Menus and item availability','Orders, point of sale and receipts','Table reservations']},
  {id:'stock',title:'Inventory & stock',icon:Boxes,copy:'Track ingredients and coordinate purchasing with vendors.',items:['Stock movements','Inventory adjustments','Vendor records and purchasing']},
  {id:'reports',title:'Sales & reports',icon:ChartNoAxesCombined,copy:'Follow sales and understand the financial side of each shift.',items:['Financial records and insights','Tax configuration','Payments and receipts']},
  {id:'loyalty',title:'Customers & loyalty',icon:Users,copy:'Get to know returning guests and manage customer offers.',items:['Customer profiles','Discounts and promotions','Customer notifications']},
  {id:'delivery',title:'Order delivery',icon:Truck,copy:'Coordinate delivery orders from the counter to the doorstep.',items:['Delivery management','Order status tracking','Delivery notifications']}
]
export function Header(){return <header className="market-head"><Link className="wordmark" href="/"><img src="/market/soqive.svg" alt="Soqive" width="144" height="54"/></Link><nav><Link href="/">Home</Link><Link href="/features">Features</Link><Link href="/store">Storefront</Link></nav><Link className="login" href="/login">Sign in <ArrowUpRight size={16}/></Link></header>}
