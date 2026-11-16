import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import ResultsScreen from '@/components/results/ResultsScreen'
import { getPrices } from '@/lib/api'
import { resultDescription, resultTitle } from '@/lib/results'
import { DISTRICTS, VACCINES, findDistrict, findVaccine, resultPath } from '@/lib/slugs'

// 페이지 전체가 캐시된 데이터로만 만들어져야 한다. 목록에 없는 주소의 첫 요청도 완성된 페이지를
// 기다리므로, 대응표에 없는 주소는 실제 404 응답이 된다.
export const ensureStatic = 'navigation'

// 미리 만들 페이지는 대응표에서 뽑는다. 백엔드의 구 목록은 가격이 있는 구만 주므로 쓰지 않는다.
export function generateStaticParams() {
  return VACCINES.flatMap((vaccine) =>
    DISTRICTS.map((district) => ({ vaccine: vaccine.slug, district: district.slug })),
  )
}

type Props = PageProps<'/[vaccine]/[district]'>

async function resolve(params: Props['params']) {
  const { vaccine: vaccineSlug, district: districtSlug } = await params
  const vaccine = findVaccine(vaccineSlug)
  const district = findDistrict(districtSlug)
  if (!vaccine || !district) notFound()
  return { vaccine, district }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { vaccine, district } = await resolve(params)
  const prices = await getPrices(vaccine.code, district.code)
  return {
    title: resultTitle(vaccine, district, prices.fetched_at),
    description: resultDescription(vaccine, district, prices.summary.count, prices.fetched_at),
    // ?src= 같은 꼬리표가 붙은 주소가 별개 페이지로 잡히지 않게 한다.
    alternates: { canonical: resultPath(vaccine, district) },
  }
}

export default async function DistrictResultsPage({ params }: Props) {
  const { vaccine, district } = await resolve(params)
  return <ResultsScreen vaccine={vaccine} district={district} />
}
