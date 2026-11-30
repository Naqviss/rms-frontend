import { Header, groups } from '@/components/market/market'
import '../market.css'
export const metadata={title:{absolute:'Platform features | Soqive'}}
export default function Features(){return <main className="market" dir="ltr"><Header/><section className="feature-intro"><h1>Platform <em>features.</em></h1><p>Explore the planned tools for managing your stores, serving guests and tracking performance.</p></section><section className="feature-grid">{groups.map(({id,title,icon:Icon,copy,items})=><article key={id} id={id}><Icon/><h2>{title}</h2><p>{copy}</p><ul>{items.map(item=><li key={item}>{item}</li>)}</ul></article>)}</section></main>}
