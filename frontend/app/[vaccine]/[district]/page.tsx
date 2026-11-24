import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import PageTransition from '@/components/PageTransition'
import ResultsScreen from '@/components/results/ResultsScreen'
import { getPrices } from '@/lib/api'
import { resultDescription, resultTitle } from '@/lib/results'
import { pageMetadata } from '@/lib/seo'
import { DISTRICTS, VACCINES, findDistrict, findVaccine, resultPath } from '@/lib/slugs'

// 페이지 전체가 캐시된 데이터로만 만들어져야 한다. 목록에 없는 주소의 첫 요청도 완성된 페이지를
// 기다리므로, 대응표에 없는 주소는 실제 404 응답이 된다.
export const ensureStatic = 'navigation'

// 주소 값(params)을 <Suspense> 밖에서 읽으므로, 다른 결과 화면으로 옮겨 갈 때 새 화면이 다 올 때까지
// 이전 화면이 남는다. 이것을 허용한다고 알려서 개발 서버의 "encountered URL data" 경고를 끈다.
//
// <Suspense>로 감싸면 경고는 사라지지만, 미리 만든 HTML에 "불러오는 자리"가 먼저 들어가고
// 실제 내용은 숨긴 채 스크립트로 바꿔 끼우게 된다. 스크립트 없이 읽는 검색 수집기와 미리보기에는
// 빈 화면이 된다. 이 사이트는 검색 유입이 중요하므로 완성된 HTML을 택한다.
export const instant = false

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
  // 대표 주소는 꼬리표(?src= 등)를 뗀 주소다. 가격을 보고한 병원이 없는 구는 검색에 내놓지 않는다.
  return pageMetadata({
    title: resultTitle(vaccine, district, prices.fetched_at),
    description: resultDescription(vaccine, district, prices.summary.count, prices.fetched_at),
    path: resultPath(vaccine, district),
    empty: prices.summary.count === 0,
  })
}

export default async function DistrictResultsPage({ params }: Props) {
  const { vaccine, district } = await resolve(params)
  return (
    <PageTransition>
      <ResultsScreen vaccine={vaccine} district={district} />
    </PageTransition>
  )
}
