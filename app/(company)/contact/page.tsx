import Link from 'next/link'
import type { Metadata } from 'next'
import { ArrowUpRight, CircleHelp, Mail, ShieldCheck, Store } from 'lucide-react'
import { supportEmail } from '@/lib/public-site'
import { ContactForm } from './contact-form'
import { CopyEmail } from './copy-email'
import './contact.css'

export const metadata: Metadata = {
  title: 'Contact Us',
  description: 'Contact Soqive for product questions, account help and privacy requests.',
}

const topics = [
  {
    title: 'Workspace support',
    icon: Store,
    description: 'Include your business or workspace name, the page you were on, and what happened.',
    action: 'Get workspace help',
  },
  {
    title: 'Product questions',
    icon: CircleHelp,
    description: 'Tell us about your restaurant or shop and what you’d like to manage with Soqive.',
    action: 'Ask about Soqive',
  },
  {
    title: 'Privacy requests',
    icon: ShieldCheck,
    description: 'Ask how we handle your information or request access, correction, or deletion.',
    action: 'Send a privacy request',
  },
]

export default function ContactPage() {
  return (
    <div className="contact-page">
      <div className="contact-hero">
        <header className="contact-intro">
          <h1>Contact Us</h1>
          <p>Get help with your workspace, ask about Soqive, or contact us about your information.</p>
        </header>

        <ContactForm email={supportEmail} />

        <section className="contact-email-panel" aria-labelledby="contact-email-title">
          <div>
            <h2 id="contact-email-title"><Mail size={24} aria-hidden="true" /> Email Soqive support</h2>
            <a className="contact-email" href={`mailto:${supportEmail}`}>{supportEmail}</a>
          </div>
          <CopyEmail email={supportEmail} />
        </section>
      </div>

      <section className="contact-topics" aria-labelledby="contact-topics-title">
        <h2 id="contact-topics-title">What can we help with?</h2>
        <div className="contact-topic-grid">
          {topics.map(({ title, icon: Icon, description, action }) => (
            <article className="contact-topic" key={title}>
              <Icon className="contact-topic-icon" size={24} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
              <a href={`mailto:${supportEmail}?subject=${encodeURIComponent(title)}`}>
                {action} <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </article>
          ))}
        </div>
      </section>

      <p className="contact-note">
        Keep passwords, verification codes, and payment card details out of your email. See our <Link href="/privacy">Privacy Policy</Link> for how we handle information.
      </p>
    </div>
  )
}
