import type { MetadataRoute } from 'next'
import { publicOrigin } from '@/lib/public-site'

// Signed-in workspace routes (app/(app)/*), which are not public pages.
const privatePaths = ['/api/', '/admin', '/login', ...['branches','cms','customers','dashboard','delivery','employees','finance','integrations','inventory','menu','orders','promotions','receipts','reports','reservations','settings','subscription','sync','taxes','users','vendors','website'].map(p => `/${p}`)]

export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: { userAgent: '*', allow: '/', disallow: privatePaths },
    sitemap: new URL('/sitemap.xml', await publicOrigin()).href,
  }
}
