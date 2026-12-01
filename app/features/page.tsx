import { Header, Footer, groups, productAreas } from '@/components/market/market'
import '../market.css'
import '../landing.css'

export const metadata = { title: { absolute: 'Restaurant & shop management tools | Soqive' } }

export default function Features() {
  return <main className="market management-catalog" dir="ltr">
    <Header/>
    <section className="feature-intro">
      <h1>Management <em>tools.</em></h1>
      <p>Explore the planned restaurant, shop and back-office tools by the job your team needs to do.</p>
      <nav aria-label="Management areas">{productAreas.map(area => <a key={area.id} href={'#'+area.id}>{area.title}</a>)}</nav>
    </section>
    {productAreas.map(area => <section className="catalog-area" key={area.id} id={area.id}>
      <h2>{area.title}</h2><p>{area.description}</p>
      <div className="feature-grid">{area.modules.map(id=>{
        const item=groups.find(group=>group.id===id)!
        return <article key={id} id={id}><item.icon/><h3>{item.title}</h3><p>{item.copy}</p>
          <ul>{item.items.map(text=><li key={text}>{text}</li>)}</ul></article>
      })}</div>
    </section>)}
    <Footer/>
  </main>
}
