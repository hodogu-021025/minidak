import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import HospitalScreen from '@/components/hospital/HospitalScreen'
import { getHospital, getPrices } from '@/lib/api'
import { hospitalDescription, hospitalTitle, parseHospitalId, vaccinePrices } from '@/lib/hospital'
import { VACCINES } from '@/lib/slugs'

// 두 설정 모두 app/[vaccine]/[district]/page.tsx와 같은 이유.
// 없는 병원 번호의 첫 요청도 완성된 페이지를 기다리므로 실제 404 응답이 된다.
export const ensureStatic = 'navigation'
export const instant = false

/**
 * 미리 만들 병원은 백신별 가격 목록에 나오는 병원 전부다.
 * 빌드한 뒤에 새로 생긴 병원은 첫 방문 때 만들어진다.
 */
export async function generateStaticParams() {
  const lists = await Promise.all(VACCINES.map((vaccine) => getPrices(vaccine.code)))
  const ids = new Set(lists.flatMap((list) => list.hospitals.map((hospital) => hospital.id)))
  return [...ids].sort((a, b) => a - b).map((id) => ({ id: String(id) }))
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
  return {
    title: hospitalTitle(hospital),
    description: hospitalDescription(hospital, vaccinePrices(hospital.prices)),
    // ?item=&sggu= 꼬리표가 붙은 주소가 별개 페이지로 잡히지 않게 한다.
    alternates: { canonical: `/hospitals/${hospital.id}` },
  }
}

export default async function HospitalPage({ params }: Props) {
  return <HospitalScreen hospital={await resolve(params)} />
}
