import Link from 'next/link'

import LinkPending from '@/components/LinkPending'
import Notice from '@/components/Notice'
import TrackView from '@/components/TrackView'
import { getDistricts, getItems, getPrices } from '@/lib/api'
import { formatFetchedDate } from '@/lib/format'
import { districtOptions } from '@/lib/picker'
import { areaName, hospitalHref } from '@/lib/results'
import { VACCINES, resultPath, type District, type Vaccine } from '@/lib/slugs'

import DistrictSwitcher from './DistrictSwitcher'
import HospitalList from './HospitalList'
import PriceSummary from './PriceSummary'

/**
 * 결과 화면. 구별 페이지와 서울 전체 페이지가 함께 쓴다.
 * 넓은 화면에서는 왼쪽에 제목·요약·알아둘 점, 오른쪽에 병원 목록을 둔다.
 * 좁은 화면에서는 제목 → 요약 → 목록 → 알아둘 점 순으로 쌓인다.
 */
export default async function ResultsScreen({ vaccine, district }: { vaccine: Vaccine; district?: District }) {
  const [prices, items, districtList] = await Promise.all([
    getPrices(vaccine.code, district?.code),
    getItems(),
    getDistricts(vaccine.code),
  ])
  const area = areaName(district)
  const { item, summary, fetched_at: fetchedAt } = prices
  const dosesByCode = new Map(items.map((i) => [i.code, i.doses]))
  const hospitals = prices.hospitals.map((h) => ({ ...h, href: hospitalHref(h.id, vaccine, district) }))
  const empty = summary.count === 0

  return (
    <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-10 py-10 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:py-14">
      <div className="lg:col-span-5">
        <h1 className="text-3xl font-normal tracking-tight sm:text-4xl">
          {area} {vaccine.label} 가격
        </h1>
        {!empty && (
          <p className="mt-4 text-lg">
            병원급 의료기관 {summary.count}곳이 보고한 {item.category} 예방접종 가격입니다.
            {fetchedAt && <> {formatFetchedDate(fetchedAt)} 기준.</>}
          </p>
        )}

        <nav aria-label="백신 바꾸기" className="mt-6 flex flex-wrap gap-2">
          {VACCINES.map((v) => {
            const doses = dosesByCode.get(v.code)
            return (
              <Link
                key={v.slug}
                href={resultPath(v, district)}
                className="chip"
                aria-current={v.slug === vaccine.slug ? 'page' : undefined}
              >
                {v.label}
                {doses !== undefined && <span className="font-normal">{doses}회 접종</span>}
                <LinkPending />
              </Link>
            )
          })}
        </nav>

        <div className="mt-4">
          <DistrictSwitcher vaccine={vaccine} district={district} options={districtOptions(districtList.districts)} />
        </div>

        {empty ? (
          <div className="mt-8">
            <p className="text-lg">
              {fetchedAt && <>{formatFetchedDate(fetchedAt)} 기준으로 </>}
              {area}에는 {vaccine.label} 가격을 보고한 병원이 없습니다.
            </p>
            {district && (
              <Link href={resultPath(vaccine)} className="btn btn-primary mt-6 w-full sm:w-auto">
                서울 전체 {vaccine.label} 가격 보기
                <LinkPending />
              </Link>
            )}
          </div>
        ) : (
          <>
            {district && (
              <p>
                <Link href={resultPath(vaccine)} className="link relative inline-flex min-h-12 items-center rounded-sm">
                  서울 전체 {vaccine.label} 가격 보기
                  <LinkPending />
                </Link>
              </p>
            )}
            <div className="mt-8">
              <PriceSummary area={area} item={item} summary={summary} />
            </div>
          </>
        )}
      </div>

      {!empty && (
        <section className="lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1">
          <h2 className="text-2xl font-medium tracking-tight">
            병원별 가격
          </h2>
          <div className="mt-4">
            <HospitalList hospitals={hospitals} doses={item.doses} showDistrict={!district} />
          </div>
        </section>
      )}

      <div className="lg:col-span-5 lg:row-start-2">
        <Notice fetchedAt={fetchedAt} />
      </div>

      <TrackView event={{ kind: 'view_results', item: vaccine.code, sggu: district?.code }} />
    </div>
  )
}
