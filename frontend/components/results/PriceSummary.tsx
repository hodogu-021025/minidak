import PriceText from '@/components/PriceText'
import type { Item, Summary } from '@/lib/api'
import { summaryLine } from '@/lib/results'

/**
 * 지역 전체의 가격 요약 한 줄. 종별 필터와 관계없이 항상 지역 전체 기준이다.
 * 예: '1회 239,950~300,000원, 가운데 가격 250,000원' (범위는 크게, 가운데 가격은 보통 크기)
 *
 * 예전에는 가장 낮은 곳·가운데·가장 높은 곳을 세 줄(2회 백신은 총액까지 여섯 줄)로 보여서
 * 휴대폰 첫 화면에 병원이 하나도 들어가지 않았다. 가장 낮은 곳은 목록 첫 줄에도 나오므로 한 줄로 줄였다.
 * 실험에서 켜고 끌 수 있도록 독립된 부품으로 둔다.
 */
export default function PriceSummary({ item, summary }: { item: Item; summary: Summary }) {
  const line = summaryLine(summary, item.doses)
  if (!line) return null
  // 가격 범위를 크게 쓰고, 가운데 가격은 그 뒤에 보통 크기로 붙인다.
  // 한 줄에 다 들어가지 않으면 '가운데 가격 180,000원'이 묶음째 다음 줄로 내려간다(inline-block).
  // 묶음이 한 줄보다 길 때(아주 큰 글자)만 '가운데 가격'과 금액 사이에서 바꾼다.
  return (
    <p className="tabular-nums">
      <span className="text-xl font-medium tracking-tight">
        <PriceText text={line.range} />
      </span>
      {line.median && (
        <>
          {', '}
          <span className="inline-block">
            <span className="whitespace-nowrap">가운데 가격</span> <span className="whitespace-nowrap">{line.median}</span>
          </span>
        </>
      )}
    </p>
  )
}
