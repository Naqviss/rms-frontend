import type { Metadata } from 'next'
import { supportEmail } from '@/lib/public-site'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'Learn what information Soqive handles, how it is used and where to send privacy requests.',
}

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p>This policy describes how Soqive handles information when you visit our website, use the platform or contact support.</p>

      <section>
        <h2>Information we handle</h2>
        <ul>
          <li>Account and workspace information, such as your name, email address, phone number, business name and role.</li>
          <li>Information businesses and their teams enter into Soqive, such as staff and customer records, orders, reservations and delivery details.</li>
          <li>Support messages and any information you choose to include.</li>
          <li>Website and device information, such as pages visited, browser details and interactions with the site.</li>
        </ul>
      </section>

      <section>
        <h2>How we use information</h2>
        <p>We use information to set up accounts, sign users in, manage workspace access, provide the platform’s features, respond to support requests and understand how the website is used.</p>
      </section>

      <section>
        <h2>Browser storage and analytics</h2>
        <p>Soqive uses local storage to keep you signed in and remember your workspace. We use Google Tag Manager to load measurement tags and Vercel Web Analytics to measure site traffic. Microsoft Clarity can record interactions such as clicks and scrolling and may use cookies. Clearing local storage can sign you out and reset saved preferences.</p>
      </section>

      <section>
        <h2>Who can access information</h2>
        <p>Authorized team members can access workspace information according to their assigned permissions. Service providers that help deliver the platform, such as analytics providers, may process information needed to provide their services.</p>
      </section>

      <section>
        <h2>Privacy questions and requests</h2>
        <p>To ask about your information or request access, correction or deletion, email <a href={`mailto:${supportEmail}`}>{supportEmail}</a>. If your request concerns a record held by a restaurant or shop using Soqive, you can also contact that business directly.</p>
      </section>
    </>
  )
}
