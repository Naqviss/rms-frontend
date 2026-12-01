import { headers } from 'next/headers'

export const publicPages = ['/', '/features', '/store'] as const

export async function publicOrigin() {
  if (process.env.SITE_URL) return new URL(process.env.SITE_URL).origin

  const requestHeaders = await headers()
  const host = requestHeaders.get('host')
  if (!host) throw new Error('Set SITE_URL when the request has no Host header.')
  const protocol = requestHeaders.get('x-forwarded-proto')?.split(',')[0].trim()
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
  return new URL(`${protocol === 'http' || (!protocol && local) ? 'http' : 'https'}://${host}`).origin
}
