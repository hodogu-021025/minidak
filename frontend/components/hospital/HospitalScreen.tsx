import Notice from '@/components/Notice'
import TrackView from '@/components/TrackView'
import { getPrices, type HospitalDetail } from '@/lib/api'
import { contactNote, defaultBackLink, vaccinePrices } from '@/lib/hospital'
import { latestFetchedAt } from '@/lib/picker'

import BackLink from './BackLink'
import HospitalActions from './HospitalActions'
import HospitalPrices from './HospitalPrices'

/**
 * 병원 상세 화면. 가격을 확인하고 지도나 홈페이지로 넘어가는 곳이다.
 * 넓은 화면에서는 왼쪽에 이름·버튼·알아둘 점, 오른쪽에 가격을 둔다.
 * 좁은 화면에서는 이름 → 가격 → 버튼 → 알아둘 점 순으로 쌓인다.
 */
export default async function HospitalScreen({ hospital }: { hospital: HospitalDetail }) {
  const prices = vaccinePrices(hospital.prices)
  // 구의 가격 요약은 구별 결과 화면과 같은 호출이라 캐시를 함께 쓴다.
  const districtLists = await Promise.all(prices.map(({ vaccine }) => getPrices(vaccine.code, hospital.sggu_cd)))
  const rows = prices.map((entry, index) => ({ ...entry, districtSummary: districtLists[index].summary }))
  const fetchedAt = latestFetchedAt(prices.map(({ price }) => price.fetched_at))
  const note = contactNote(hospital)

  return (
    <div className="wrap grid gap-x-6 gap-y-8 py-10 lg:grid-cols-12 lg:grid-rows-[auto_auto_auto_1fr] lg:py-14">
      <div className="lg:col-span-5">
        <BackLink fallback={defaultBackLink(hospital, prices)} />
        <h1 className="mt-2 text-3xl font-normal tracking-tight sm:text-4xl">{hospital.name}</h1>
        <p className="mt-3 text-lg">
          {hospital.cl_name} · {hospital.sido_name} {hospital.sggu_name}
        </p>
        {hospital.address && <p className="mt-1">{hospital.address}</p>}
      </div>

      <div className="lg:col-span-7 lg:col-start-6 lg:row-span-4 lg:row-start-1">
        <HospitalPrices rows={rows} districtName={hospital.sggu_name} />
      </div>

      {/*
        좁은 화면에서는 버튼을 화면 아래에 붙여 둔다. 가격이 여러 줄이어도 버튼이 항상 보인다.
        제자리(가격 아래)까지 내려가면 붙지 않고 그 자리에 놓인다. 양옆은 화면 끝까지 흰 바탕을 깐다.
      */}
      <section className="border-line bg-bg max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:-mx-(--gut) max-lg:border-t max-lg:px-(--gut) max-lg:pt-3 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:col-span-5 lg:row-start-2">
        <h2 className="sr-only">위치와 연락처</h2>
        <HospitalActions
          hospital={{
            id: hospital.id,
            name: hospital.name,
            sido_name: hospital.sido_name,
            sggu_name: hospital.sggu_name,
            phone: hospital.phone,
            homepage: hospital.homepage,
          }}
        />
      </section>

      {note && <p className="-mt-4 lg:col-span-5 lg:row-start-3">{note}</p>}

      <div className="lg:col-span-5 lg:row-start-4">
        <Notice fetchedAt={fetchedAt} />
      </div>

      <TrackView event={{ kind: 'view_hospital', hospital: hospital.id }} withContext />
    </div>
  )
}
