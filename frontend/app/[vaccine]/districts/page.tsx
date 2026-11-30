import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import DistrictGrid from '@/components/DistrictGrid'
import LinkPending from '@/components/LinkPending'
import PageTransition from '@/components/PageTransition'
import { getDistricts } from '@/lib/api'
import { districtOptions } from '@/lib/picker'
import { pageMetadata } from '@/lib/seo'
import { VACCINES, districtPickerPath, findVaccine, resultPath } from '@/lib/slugs'

// 두 설정 모두 app/[vaccine]/[district]/page.tsx와 같은 이유.
// 이 폴더 이름(districts)은 구 주소(/싱그릭스/강남구)보다 먼저 맞춰진다. 구 이름과 겹치지 않게 둔다(DISTRICT_PICKER_SEGMENT).
export const ensureStatic = 'navigation'
export const instant = false

export function generateStaticParams() {
  return VACCINES.map((vaccine) => ({ vaccine: vaccine.slug }))
}

type Props = PageProps<'/[vaccine]/districts'>

async function resolve(params: Props['params']) {
  const { vaccine: vaccineSlug } = await params
  const vaccine = findVaccine(vaccineSlug)
  if (!vaccine) notFound()
  return vaccine
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const vaccine = await resolve(params)
  return pageMetadata({
    title: `${vaccine.label} 가격을 볼 구 고르기`,
    description: `서울 25개 구 중에서 ${vaccine.label} 가격을 볼 구를 고릅니다. 구마다 가격을 보고한 병원 수를 함께 보여줍니다.`,
    path: districtPickerPath(vaccine),
  })
}

/**
 * 구 고르기. 홈에서 백신을 누르면 온다(홈 → 구 고르기 → 결과).
 * 구마다 가격을 보고한 병원 수를 보여 주고, 병원이 없는 구는 "자료 없음"으로 둔다(DistrictGrid).
 * 맨 위에 서울 전체 결과로 가는 버튼을 둔다. 사는 구를 정하지 않은 사람도 바로 볼 수 있게 한다.
 */
export default async function DistrictPickerPage({ params }: Props) {
  const vaccine = await resolve(params)
  const list = await getDistricts(vaccine.code)
  return (
    <PageTransition>
      <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-y-8 py-10">
        <div>
          <h1 className="text-3xl font-normal tracking-tight">어느 구에서 찾을까요?</h1>
          <p className="mt-4 text-lg">
            {vaccine.label} 가격을 볼 구를 고르세요. 구마다 가격을 보고한 병원 수를 함께 적었습니다.
          </p>
        </div>

        <div>
          <Link href={resultPath(vaccine)} className="btn btn-primary w-full">
            서울 전체 {vaccine.label} 가격 보기
            <LinkPending />
          </Link>
          <div className="mt-4">
            <DistrictGrid vaccine={vaccine} options={districtOptions(list.districts)} />
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
