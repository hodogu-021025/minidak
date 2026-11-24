import PriceText from '@/components/PriceText'
import type { Summary } from '@/lib/api'
import { dosePriceLines, formatDay, formatWon } from '@/lib/format'
import type { VaccinePrice } from '@/lib/hospital'

import ContextOrder from './ContextOrder'

export type PriceRow = VaccinePrice & {
  /** 이 병원이 있는 구의, 같은 백신 가격 요약 */
  districtSummary: Summary
}

/**
 * 병원이 보고한 백신별 가격. 가격마다 그 구의 가운데 가격을 기준으로 함께 보여준다.
 * 비싸다, 싸다 같은 평가나 순위는 쓰지 않는다. 판단은 보는 사람이 한다.
 * 보다가 온 백신이 있으면 그 백신을 맨 앞에 둔다(ContextOrder).
 */
export default function HospitalPrices({ rows, districtName }: { rows: readonly PriceRow[]; districtName: string }) {
  return (
    <section>
      <h2 className="text-2xl font-medium tracking-tight">백신별 가격</h2>
      {rows.length === 0 ? (
        <p className="mt-4 text-lg">지금은 이 병원이 보고한 대상포진 예방접종 가격이 없습니다.</p>
      ) : (
        <dl className="mt-2">
          <ContextOrder
            entries={rows.map(({ vaccine, price, districtSummary }) => {
              const doses = price.item.doses
              const lines = dosePriceLines(price, doses)
              return {
                slug: vaccine.slug,
                node: (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line py-4">
                    <dt className="text-lg font-medium">{vaccine.label}</dt>
                    <dd className="ml-auto text-right tabular-nums">
                      <span className="block text-2xl font-medium tracking-tight">
                        {lines.total !== null && <span className="text-base font-normal">1회 </span>}
                        <PriceText text={lines.perDose} />
                      </span>
                      {lines.total !== null && (
                        <span className="block">
                          <PriceText text={lines.total} />
                        </span>
                      )}
                    </dd>
                    <dd className="mt-1 basis-full tabular-nums">
                      <DistrictReference summary={districtSummary} districtName={districtName} multiDose={doses > 1} />
                    </dd>
                    <dd className="basis-full text-sm tabular-nums">
                      {doses}회 접종 · {formatDay(price.effective_from)}부터 적용
                    </dd>
                  </div>
                ),
              }
            })}
          />
        </dl>
      )}
    </section>
  )
}

/** 구의 가운데 가격. 한 줄에 들어가도록 짧게 쓴다. */
function DistrictReference({
  summary,
  districtName,
  multiDose,
}: {
  summary: Summary
  districtName: string
  multiDose: boolean
}) {
  if (summary.median === null) return null
  if (summary.count <= 1) return <>{districtName}에서는 이 병원만 보고한 백신입니다.</>
  return (
    <>
      {districtName} {summary.count}곳 가운데 가격{' '}
      <span className="whitespace-nowrap">
        {multiDose && '1회 '}
        {formatWon(summary.median)}
      </span>
    </>
  )
}
