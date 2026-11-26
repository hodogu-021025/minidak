import type { MetadataRoute } from 'next'

import { getDistricts, getListedHospitalIds, getPrices } from '@/lib/api'
import { siteUrl } from '@/lib/config'
import { districtOptions, latestFetchedAt } from '@/lib/picker'
import { siteIsIndexable, sitemapEntries } from '@/lib/seo'
import { VACCINES } from '@/lib/slugs'
import { CHECKED_ON } from '@/lib/vaccineInfo'

/**
 * /sitemap.xml. 내용이 있는 페이지만 넣는다(lib/seo.ts의 sitemapEntries).
 * 사이트 주소가 로컬이면 비운다. 로컬 주소가 검색엔진에 제출되지 않게 한다.
 * 데이터는 페이지와 같은 캐시를 쓴다.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!siteIsIndexable()) return []

  const [districtLists, seoulLists, hospitalIds] = await Promise.all([
    Promise.all(VACCINES.map((vaccine) => getDistricts(vaccine.code))),
    Promise.all(VACCINES.map((vaccine) => getPrices(vaccine.code))),
    getListedHospitalIds(),
  ])

  return sitemapEntries({
    base: siteUrl(),
    lastModified: latestFetchedAt(seoulLists.map((list) => list.fetched_at)),
    guideLastModified: CHECKED_ON,
    vaccines: VACCINES.map((vaccine, index) => ({
      slug: vaccine.slug,
      districtSlugs: districtOptions(districtLists[index].districts)
        .filter((option) => option.count > 0)
        .map((option) => option.district.slug),
    })),
    hospitalIds,
  })
}
