import Image from 'next/image'
import Link from 'next/link'
import type { Metadata } from 'next'
import { ArrowDownRight, ClipboardCheck, Eye, Store, Target, Utensils } from 'lucide-react'
import { OperationsAnimation } from './operations-animation'
import kitchen from '@/public/about/restaurant-kitchen.webp'
import shop from '@/public/about/shop-checkout.webp'
import './about.css'

// These static WebP variants remain responsive when the site image optimizer is disabled.
const workplaceImageSizes = '(max-width: 640px) 91vw, (max-width: 1265px) 45vw, 564px'

export const metadata: Metadata = {
  title: 'About Us',
  description: 'Learn how Soqive helps restaurants and shops run checkout, manage orders, track inventory and oversee staff across locations.',
}

export default function AboutPage() {
  return (
    <div className="about-page">
      <header className="about-intro">
        <h1>About Us</h1>
        <p>Soqive is a management platform for restaurants and shops. It brings together the work that happens at the counter, in the kitchen, in the stockroom and in the office. Teams can take orders, record sales, manage inventory and review business activity in one workspace. Owners can organize that work by location and give staff access based on what they need to do on shift.</p>
      </header>

      <OperationsAnimation />

      <section className="about-purpose" aria-label="Mission, vision and objectives">
        <div>
          <h2><Target aria-hidden="true" size={22} /> Mission</h2>
          <p>Help restaurant and shop teams run their day-to-day operations in one place, with shared records for sales, orders, stock and staff.</p>
        </div>
        <div>
          <h2><Eye aria-hidden="true" size={22} /> Vision</h2>
          <p>Give independent businesses the visibility to run each shift with confidence and keep a clear view of operations as they add locations.</p>
        </div>
        <div>
          <h2><ClipboardCheck aria-hidden="true" size={22} /> Objectives</h2>
          <ul>
            <li>Make handoffs between teams easier to follow.</li>
            <li>Keep sales and stock records easy to find.</li>
            <li>Give staff access to the tools they need for their role.</li>
          </ul>
        </div>
      </section>

      <div className="about-workplaces">
        <Link href="#restaurant-operations">
          <picture>
            <source
              type="image/webp"
              srcSet={`/about/restaurant-kitchen-640.webp 640w, ${kitchen.src} 1536w`}
              sizes={workplaceImageSizes}
            />
            <Image src={kitchen} alt="Cook plating a meal at the pass in a restaurant kitchen" />
          </picture>
          <span><Utensils aria-hidden="true" size={18} /> How restaurants use Soqive <ArrowDownRight aria-hidden="true" size={18} /></span>
        </Link>
        <Link href="#shop-operations">
          <picture>
            <source
              type="image/webp"
              srcSet={`/about/shop-checkout-640.webp 640w, ${shop.src} 1536w`}
              sizes={workplaceImageSizes}
            />
            <Image src={shop} alt="Shopkeeper scanning a carton at a grocery checkout" />
          </picture>
          <span><Store aria-hidden="true" size={18} /> How shops use Soqive <ArrowDownRight aria-hidden="true" size={18} /></span>
        </Link>
      </div>

      <article className="about-story" aria-label="How Soqive works">
        <p>A busy shift involves dozens of small decisions. Is a menu item still available? Has that delivery been assigned? Does the shop need to reorder a product before the weekend? Soqive gives the people making those decisions a place to record what happened and find it again when they need it. The details that matter at noon can also help a manager make sense of the day at closing.</p>

        <section id="restaurant-operations">
          <h2>From the dining room to the kitchen</h2>
          <p>Restaurant service depends on clear handoffs. The front-of-house team manages tables and reservations while the kitchen needs to see which orders are waiting to be prepared. Soqive supports dine-in and takeaway orders and gives kitchen staff a display where they can follow incoming work. Teams can manage menus and item availability as part of the same workflow. When an item sells out during service, staff can update its availability so the people taking the next order have current information.</p>
          <p>Delivery adds another handoff. A meal can be ready for pickup before a rider has been assigned. With Soqive’s delivery tools, staff can assign orders to riders and follow each order’s status. That gives the team a way to answer a customer who calls about an order while the kitchen continues preparing the next one.</p>
        </section>

        <section id="shop-operations">
          <h2>Running the shop counter</h2>
          <p>For shops, the point of sale is where product information, prices and customer service come together. Staff can ring up purchases, apply discounts, record payments and issue receipts. When a customer asks about the price they paid or needs a copy of a receipt, the business has a sales record to check. Managers can also review sales after a shift and look at the transactions behind the total.</p>
          <p>The work at a shop extends beyond the checkout. Someone has to keep product records current, check what is still on the shelf and decide what to order next. Soqive brings sales and inventory tools into the same workspace, so teams can review what sold and check what they have before placing another supplier order.</p>
        </section>

        <section>
          <h2>Keeping track of stock and purchasing</h2>
          <p>The stockroom tells a different part of the story from the sales report. A restaurant might use the same ingredient in several dishes, and a shop might move products between locations. Soqive supports stock counts, inventory adjustments, waste records and transfers. If a physical count differs from the recorded quantity, staff can review recent movements and enter an adjustment when appropriate. They can also record stock discarded due to damage or spoilage so that loss is visible when someone reviews the inventory.</p>
          <p>Teams can manage suppliers and create purchase orders for products or ingredients they need. A manager planning a weekend order can review stock on hand and check existing purchase orders before deciding what to buy. Keeping a purchase order on record also gives the team a reference for what it expected to receive from the supplier.</p>
        </section>

        <section>
          <h2>Managing people and locations</h2>
          <p>A cashier, a kitchen team member and a business owner use different parts of the same operation. Soqive lets businesses assign staff roles and permissions so employees can access the tools they need. A manager can review orders and reports while a cashier focuses on the transactions at their counter. For businesses with multiple branches, location settings help teams organize everyday work and review what is happening at each site.</p>
          <p>This can be useful as responsibilities change. An owner who starts with one location may handle purchasing, reporting and staff access personally. If the business adds another site or brings in a manager, roles and branch settings give the owner a way to assign those responsibilities within the workspace.</p>
        </section>

        <section>
          <h2>Reviewing the day and planning the next one</h2>
          <p>At close, a manager may need to review transactions, check receipts and record expenses before handing over to the next shift. Soqive provides sales reports and closing tools for that work. The records also help when questions come up later, such as whether a discount was applied to a sale or which expenses were recorded during a particular period.</p>
          <p>Businesses that run offers can use customer profiles, promotions and loyalty tools to support repeat visits. A shop might run a discount on selected products, while a restaurant might use a loyalty program to reward returning guests. Each business can decide which offers make sense for its customers and how to handle them at checkout.</p>
        </section>

        <section>
          <h2>Get to know Soqive</h2>
          <p>Start with the parts of the business you handle most often. If your team spends the day taking orders, look at checkout and kitchen workflows. If you spend more time counting products or placing supplier orders, explore inventory and purchasing. The <Link href="/features">features page</Link> has more detail on each area. If you have a question about how Soqive would fit your business, <Link href="/contact">contact our team</Link>.</p>
        </section>
      </article>
    </div>
  )
}
