import type { Metadata } from 'next'

import Notice from '@/components/Notice'
import TrackView from '@/components/TrackView'
import VaccinePicker from '@/components/home/VaccinePicker'
import { getDistricts, getPrices } from '@/lib/api'
import { SITE_NAME } from '@/lib/config'
import { formatFetchedDate } from '@/lib/format'
import { countUniqueHospitals, latestFetchedAt, vaccineOption } from '@/lib/picker'
import { pageMetadata } from '@/lib/seo'
import { VACCINES } from '@/lib/slugs'

const TITLE = '서울 대상포진 예방접종 가격 비교'

export const metadata: Metadata = pageMetadata({
  title: `${TITLE} | ${SITE_NAME}`,
  absoluteTitle: true,
  description:
    '서울 병원이 건강보험심사평가원에 보고한 대상포진 예방접종 가격을 백신과 구를 골라 낮은 순으로 비교합니다.',
  path: '/',
})

/**
 * 홈. 백신과 구를 골라 결과 화면으로 보낸다. 가격은 여기서 보여주지 않는다.
 * 넓은 화면에서는 왼쪽에 제목과 알아둘 점, 오른쪽에 고르는 칸을 둔다.
 * 좁은 화면에서는 제목 → 고르는 칸 → 알아둘 점 순으로 쌓인다.
 */
export default async function Home() {
  const data = await Promise.all(
    VACCINES.map(async (vaccine) => {
      const [districtList, prices] = await Promise.all([getDistricts(vaccine.code), getPrices(vaccine.code)])
      return { vaccine, districtList, prices }
    }),
  )

  const vaccines = data.map(({ vaccine, districtList }) => vaccineOption(vaccine, districtList))
  // 가격 목록은 전체 병원 수와 기준일을 얻으려고 부른다(서울 전체 결과 화면과 같은 캐시를 쓴다).
  // 한 병원이 백신 여러 개를 보고하므로 백신별 병원 수를 더하지 않고 병원을 직접 센다.
  const hospitalCount = countUniqueHospitals(data.map(({ prices }) => prices.hospitals))
  const fetchedAt = latestFetchedAt(data.map(({ prices }) => prices.fetched_at))

  return (
    <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-10 py-10 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:py-14">
      <div className="lg:col-span-5">
        <h1 className="text-3xl font-normal tracking-tight sm:text-4xl">{TITLE}</h1>
        {hospitalCount > 0 && (
          <p className="mt-4 text-lg">
            서울 병원 {hospitalCount}곳의 가격을 낮은 순으로 보여줍니다. 건강보험심사평가원 자료
            {fetchedAt && <>, {formatFetchedDate(fetchedAt)} 기준</>}.
          </p>
        )}
      </div>

      <div className="lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1">
        <VaccinePicker vaccines={vaccines} />
      </div>

      <div className="lg:col-span-5 lg:row-start-2">
        <Notice fetchedAt={fetchedAt} />
      </div>

      <TrackView event={{ kind: 'view_home' }} />
    </div>
  )
}
