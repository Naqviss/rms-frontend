import type { ReactNode } from 'react'
import { Footer, Header } from '@/components/market/market'
import '../market.css'
import '../landing.css'

export default function CompanyLayout({ children }: { children: ReactNode }) {
  return (
    <div className="market company-site" dir="ltr">
      <Header />
      <main className="company-content">{children}</main>
      <Footer />
    </div>
  )
}
