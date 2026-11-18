import type { MetadataRoute } from 'next'

import { siteUrl } from '@/lib/config'
import { siteIsIndexable } from '@/lib/seo'

/**
 * /robots.txt. 수집은 막지 않는다.
 *
 * 사이트 주소가 로컬일 때도 Disallow로 막지 않는다. 막으면 검색엔진이 페이지를 읽지 못해서
 * 페이지에 붙인 noindex(lib/seo.ts)도 보지 못하고, 다른 곳에서 링크된 주소가 색인에 남을 수 있다.
 * 그때는 사이트맵 안내만 뺀다.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    ...(siteIsIndexable() ? { sitemap: `${siteUrl()}/sitemap.xml` } : {}),
  }
}
