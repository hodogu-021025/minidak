import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import PageTransition from '@/components/PageTransition'
import HospitalScreen from '@/components/hospital/HospitalScreen'
import { getHospital, getListedHospitalIds } from '@/lib/api'
import { hospitalDescription, hospitalTitle, parseHospitalId, vaccinePrices } from '@/lib/hospital'
import { pageMetadata } from '@/lib/seo'

// 두 설정 모두 app/[vaccine]/[district]/page.tsx와 같은 이유.
// 없는 병원 번호의 첫 요청도 완성된 페이지를 기다리므로 실제 404 응답이 된다.
export const ensureStatic = 'navigation'
export const instant = false

/**
 * 미리 만들 병원은 백신별 가격 목록에 나오는 병원 전부다. 사이트맵도 같은 목록을 쓴다.
 * 빌드한 뒤에 새로 생긴 병원은 첫 방문 때 만들어진다.
 */
export async function generateStaticParams() {
  const ids = await getListedHospitalIds()
  return ids.map((id) => ({ id: String(id) }))
}

type Props = PageProps<'/hospitals/[id]'>

async function resolve(params: Props['params']) {
  const id = parseHospitalId((await params).id)
  const hospital = id === null ? null : await getHospital(id)
  if (!hospital) notFound()
  return hospital
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const hospital = await resolve(params)
  const prices = vaccinePrices(hospital.prices)
  // 대표 주소는 꼬리표(?item=&sggu=)를 뗀 주소다. 가격이 없는 병원은 검색에 내놓지 않는다.
  return pageMetadata({
    title: hospitalTitle(hospital),
    description: hospitalDescription(hospital, prices),
    path: `/hospitals/${hospital.id}`,
    empty: prices.length === 0,
  })
}

export default async function HospitalPage({ params }: Props) {
  return (
    <PageTransition>
      <HospitalScreen hospital={await resolve(params)} />
    </PageTransition>
  )
}
