import type { MetadataRoute } from 'next'
import { publicOrigin, publicPages } from '@/lib/public-site'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await publicOrigin()
  return publicPages.map(path => ({ url: new URL(path, origin).href }))
}
