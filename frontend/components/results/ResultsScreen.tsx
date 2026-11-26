import Link from 'next/link'

import LinkPending from '@/components/LinkPending'
import Notice from '@/components/Notice'
import TrackView from '@/components/TrackView'
import { getDistricts, getItems, getPrices } from '@/lib/api'
import { formatFetchedDate } from '@/lib/format'
import { NAV_SWITCH } from '@/lib/navigation'
import { districtOptions } from '@/lib/picker'
import { areaName, hospitalHref } from '@/lib/results'
import { VACCINES, resultPath, type District, type Vaccine } from '@/lib/slugs'

import DistrictSwitcher from './DistrictSwitcher'
import HospitalList from './HospitalList'
import PriceSummary from './PriceSummary'
import VaccineBrief from './VaccineBrief'

/**
 * 결과 화면. 구별 페이지와 서울 전체 페이지가 함께 쓴다.
 * 한 단으로 제목·요약 한 줄 → 백신·구 바꾸기 → 목록 → 알아둘 점 순으로 쌓인다.
 * 휴대폰 첫 화면(390×844)에 첫 병원이 보이도록 목록 위를 짧게 둔다.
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
    <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-y-10 py-10">
      <div>
        <h1 className="text-3xl font-normal tracking-tight">
          {area} {vaccine.label} 가격
        </h1>
        {!empty && (
          <>
            <p className="mt-4 text-lg">
              병원급 의료기관 {summary.count}곳이 보고한 {item.category} 예방접종 가격입니다.
              {fetchedAt && <> {formatFetchedDate(fetchedAt)} 기준.</>}
            </p>
            <div className="mt-2">
              <PriceSummary item={item} summary={summary} />
            </div>
          </>
        )}

        {/*
          백신 바꾸기. 칸마다 이름 위, 접종 횟수 아래(구 목록 칸과 같은 모양). 글자 길이만큼 폭을 나눠
          한 줄에 세 칸이 들어간다. 큰 글자에서 모자라면 다음 줄로 넘어간다.
        */}
        <nav aria-label="백신 바꾸기" className="mt-6 flex flex-wrap gap-1.5">
          {VACCINES.map((v) => {
            const doses = dosesByCode.get(v.code)
            return (
              <Link
                key={v.slug}
                href={resultPath(v, district)}
                transitionTypes={NAV_SWITCH}
                scroll={false}
                replace
                className="chip chip-stack w-auto flex-auto px-1.5"
                aria-current={v.slug === vaccine.slug ? 'page' : undefined}
              >
                <span className="whitespace-nowrap">{v.label}</span>
                {doses !== undefined && <span className="text-sm font-normal">{doses}회 접종</span>}
                <LinkPending />
              </Link>
            )
          })}
        </nav>

        {/* 다른 구 보기와 서울 전체 보기를 한 줄에 둔다. 구 목록을 펼치면 그 목록이 한 줄을 다 쓴다. */}
        <div className="mt-2 flex flex-wrap items-start justify-between gap-x-4">
          <DistrictSwitcher
            vaccine={vaccine}
            district={district}
            options={districtOptions(districtList.districts)}
            className="open:basis-full"
          />
          {district && !empty && (
            <Link
              href={resultPath(vaccine)}
              transitionTypes={NAV_SWITCH}
              scroll={false}
              replace
              className="link relative inline-flex min-h-12 items-center rounded-sm"
            >
              서울 전체 보기
              <LinkPending />
            </Link>
          )}
        </div>

        {empty && (
          <div className="mt-8">
            <p className="text-lg">
              {fetchedAt && <>{formatFetchedDate(fetchedAt)} 기준으로 </>}
              {area}에는 {vaccine.label} 가격을 보고한 병원이 없습니다.
            </p>
            {district && (
              <Link
                href={resultPath(vaccine)}
                transitionTypes={NAV_SWITCH}
                replace
                className="btn btn-primary mt-6 w-full"
              >
                서울 전체 {vaccine.label} 가격 보기
                <LinkPending />
              </Link>
            )}
          </div>
        )}
      </div>

      {!empty && (
        <section>
          <h2 className="text-2xl font-medium tracking-tight">
            병원별 가격
          </h2>
          <div className="mt-4">
            <HospitalList hospitals={hospitals} doses={item.doses} showDistrict={!district} />
          </div>
        </section>
      )}

      <div>
        <VaccineBrief slug={vaccine.slug} />
      </div>

      <div>
        <Notice fetchedAt={fetchedAt} />
      </div>

      <TrackView event={{ kind: 'view_results', item: vaccine.code, sggu: district?.code }} />
    </div>
  )
}
