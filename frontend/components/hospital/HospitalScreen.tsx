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
 * 한 단으로 이름 → 가격 → 버튼 → 알아둘 점 순으로 쌓인다.
 */
export default async function HospitalScreen({ hospital }: { hospital: HospitalDetail }) {
  const prices = vaccinePrices(hospital.prices)
  // 구의 가격 요약은 구별 결과 화면과 같은 호출이라 캐시를 함께 쓴다.
  const districtLists = await Promise.all(prices.map(({ vaccine }) => getPrices(vaccine.code, hospital.sggu_cd)))
  const rows = prices.map((entry, index) => ({ ...entry, districtSummary: districtLists[index].summary }))
  const fetchedAt = latestFetchedAt(prices.map(({ price }) => price.fetched_at))
  const note = contactNote(hospital)

  return (
    <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-y-8 py-10">
      <div>
        <BackLink fallback={defaultBackLink(hospital, prices)} />
        <h1 className="mt-2 text-3xl font-normal tracking-tight">{hospital.name}</h1>
        <p className="mt-3 text-lg">
          {hospital.cl_name} · {hospital.sido_name} {hospital.sggu_name}
        </p>
        {hospital.address && <p className="mt-1">{hospital.address}</p>}
      </div>

      <div>
        <HospitalPrices rows={rows} districtName={hospital.sggu_name} />
      </div>

      {/* 버튼을 화면 아래에 붙여 둔다. 조건과 모양은 globals.css의 .action-bar. */}
      <section className="action-bar">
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

      {note && <p className="-mt-4">{note}</p>}

      <div>
        <Notice fetchedAt={fetchedAt} />
      </div>

      <TrackView event={{ kind: 'view_hospital', hospital: hospital.id }} withContext />
    </div>
  )
}
