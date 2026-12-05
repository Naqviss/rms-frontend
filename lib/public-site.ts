import { headers } from 'next/headers'

export const companyPages = [
  { href: '/about', label: 'About Us' },
  { href: '/contact', label: 'Contact Us' },
  { href: '/privacy', label: 'Privacy Policy' },
] as const

export const publicPages = ['/', '/features', '/signup', ...companyPages.map(page => page.href)] as const
export const supportEmail = 'contact@soqivo.com'

export async function publicOrigin() {
  if (process.env.SITE_URL) return new URL(process.env.SITE_URL).origin
  if (process.env.NODE_ENV === 'production') return 'https://www.soqivo.com'

  const requestHeaders = await headers()
  const host = requestHeaders.get('host')
  if (!host) throw new Error('Set SITE_URL when the request has no Host header.')
  const protocol = requestHeaders.get('x-forwarded-proto')?.split(',')[0].trim()
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
  return new URL(`${protocol === 'http' || (!protocol && local) ? 'http' : 'https'}://${host}`).origin
}
