'use client'

import { useRef, useState, type FormEvent } from 'react'
import { Mail } from 'lucide-react'
import { ApiError } from '@/services/api/client'
import { submitContact, type ContactInput } from '@/services/api/modules/contact'

const fields = [
  { key: 'name', label: 'Name', min: 3, max: 100, autoComplete: 'name' },
  { key: 'email', label: 'Email address', min: 1, max: 320, autoComplete: 'email' },
  { key: 'subject', label: 'Subject', min: 5, max: 200 },
  { key: 'message', label: 'Message', min: 10, max: 5000 },
] as const

type FieldErrors = Partial<Record<keyof ContactInput, string>>

export function ContactForm() {
  const busy = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [feedback, setFeedback] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current) return

    const form = event.currentTarget
    const data = new FormData(form)
    const read = (key: keyof ContactInput) => String(data.get(key) ?? '').trim()
    const contact = { name: read('name'), email: read('email'), subject: read('subject'), message: read('message') }
    const violations: FieldErrors = {}
    for (const { key, label, min, max } of fields) {
      const length = Array.from(contact[key]).length
      if (key === 'email') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(contact.email) || length > max) {
          violations.email = 'Enter a valid email address of at most 320 characters.'
        }
      } else if (length < min || length > max) {
        violations[key] = `${label} must be ${min}–${max} characters.`
      }
    }
    setErrors(violations)
    setFeedback('')
    if (Object.keys(violations).length) {
      setFeedback('Check the highlighted fields and try again.')
      return
    }

    busy.current = true
    setSubmitting(true)
    try {
      const receipt = await submitContact(contact)
      if (!receipt?.id) throw new Error('Missing contact submission receipt')
      form.reset()
      setFeedback('Thanks for reaching out. We’ll get back to you.')
    } catch (error) {
      if (error instanceof ApiError && error.code === 'VALIDATION_FAILED') {
        const serverErrors: FieldErrors = {}
        for (const { field, messages } of error.details?.violations ?? []) {
          const match = fields.find(({ key }) => key === field)
          if (match && messages?.length) serverErrors[match.key] = messages.join(' ')
        }
        setErrors(serverErrors)
        setFeedback(Object.keys(serverErrors).length ? 'Check the highlighted fields and try again.' : 'Check your details and try again.')
      } else if (error instanceof ApiError && error.status === 429) {
        setFeedback('Too many messages were submitted. Please try again shortly.')
      } else {
        setFeedback('We couldn’t confirm that your message was received. Please try again later or email us directly.')
      }
    } finally {
      busy.current = false
      setSubmitting(false)
    }
  }

  return (
    <section className="contact-form-panel" aria-labelledby="contact-form-title">
      <h2 id="contact-form-title">Write to us</h2>
      <p id="contact-form-help">Tell us how we can help, and we’ll reply by email.</p>

      <form className="contact-form" method="post" noValidate onSubmit={handleSubmit} aria-describedby="contact-form-help">
        {fields.map((field) => {
          const { key, label } = field
          const id = `contact-${key}`
          const props = {
            id,
            name: key,
            required: true,
            disabled: submitting,
            'aria-invalid': errors[key] ? true : undefined,
            'aria-describedby': errors[key] ? `${id}-error` : undefined,
          }
          return (
            <div key={key} className={key === 'subject' || key === 'message' ? 'contact-form-wide' : undefined}>
              <label htmlFor={id}>{label}</label>
              {key === 'message' ? <textarea {...props} rows={5} /> : (
                <input {...props} type={key === 'email' ? 'email' : 'text'} autoComplete={'autoComplete' in field ? field.autoComplete : undefined} />
              )}
              {errors[key] && <p className="contact-field-error" id={`${id}-error`}>{errors[key]}</p>}
            </div>
          )
        })}
        <div className="contact-form-wide">
          <button type="submit" disabled={submitting}>
            <Mail size={18} aria-hidden="true" /> {submitting ? 'Sending…' : 'Send message'}
          </button>
          <p className="contact-form-feedback" role="status">{feedback}</p>
        </div>
      </form>
    </section>
  )
}
