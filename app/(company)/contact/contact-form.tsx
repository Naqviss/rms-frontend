'use client'

import { useState, type FormEvent } from 'react'
import { Mail } from 'lucide-react'

export function ContactForm({ email }: { email: string }) {
  const [feedback, setFeedback] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const contact = {
      name: String(fields.get('name') ?? '').trim(),
      email: String(fields.get('email') ?? '').trim(),
      subject: String(fields.get('subject') ?? '').trim(),
      message: String(fields.get('message') ?? '').trim(),
    }

    if (!contact.name || !contact.subject || !contact.message) {
      setFeedback('Enter your name, subject, and message before opening a draft.')
      return
    }

    const body = [`Name: ${contact.name}`, `Reply email: ${contact.email}`, '', contact.message].join('\r\n')
    setFeedback('Send the draft from your email app. If it doesn’t open, you can copy the support address on this page.')
    window.location.href = `mailto:${email}?subject=${encodeURIComponent(contact.subject)}&body=${encodeURIComponent(body)}`
  }

  return (
    <section className="contact-form-panel" aria-labelledby="contact-form-title">
      <h2 id="contact-form-title">Write to us</h2>
      <p id="contact-form-help">Fill in your details to open an email draft. You’ll send it from your email app.</p>

      <form className="contact-form" method="post" onSubmit={handleSubmit} aria-describedby="contact-form-help">
        <label>
          Name
          <input name="name" autoComplete="name" maxLength={100} required />
        </label>
        <label>
          Email address
          <input name="email" type="email" autoComplete="email" maxLength={254} required />
        </label>
        <label className="contact-form-wide">
          Subject
          <input name="subject" maxLength={120} required />
        </label>
        <label className="contact-form-wide">
          Message
          <textarea name="message" rows={5} maxLength={1000} required />
        </label>
        <div className="contact-form-wide">
          <button type="submit"><Mail size={18} aria-hidden="true" /> Open email draft</button>
          <p className="contact-form-feedback" role="status">{feedback}</p>
        </div>
      </form>
    </section>
  )
}
