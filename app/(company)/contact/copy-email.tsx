'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

export function CopyEmail({ email }: { email: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle')

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(email)
      setStatus('copied')
    } catch {
      setStatus('error')
    }
  }

  const Icon = status === 'copied' ? Check : Copy

  return (
    <div>
      <button className="contact-copy" type="button" onClick={copyEmail}>
        <Icon size={17} aria-hidden="true" />
        {status === 'copied' ? 'Copied' : 'Copy email'}
      </button>
      <span className="sr-only" role="status">
        {status === 'copied' ? 'Support email copied to your clipboard.' : ''}
      </span>
      {status === 'error' && <p className="contact-copy-error" role="status">Select and copy the email address above.</p>}
    </div>
  )
}
