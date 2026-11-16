/** 가격과 날짜 표기. 화면 전체가 같은 형식을 쓰도록 여기서만 만든다. */

const wonFormatter = new Intl.NumberFormat('ko-KR')

/** 250000 → '250,000원' */
export function formatWon(amount: number): string {
  return `${wonFormatter.format(amount)}원`
}

/** 최소가와 최대가가 같으면 하나, 다르면 '200,000~250,000원' */
export function formatWonRange(min: number, max: number): string {
  if (min === max) return formatWon(min)
  return `${wonFormatter.format(min)}~${formatWon(max)}`
}

type Amount = {
  min_price: number
  max_price: number
  total_min_price: number
  total_max_price: number
}

/**
 * 가격을 두 줄로 나눠 쓸 때의 문구. 총 비용은 백엔드가 계산한 값을 그대로 쓴다.
 * - perDose: 1회 가격 ('250,000원', 범위면 '200,000~250,000원')
 * - total: 여러 번 맞는 백신의 총 비용 ('2회 총 500,000원'). 1회 접종 백신은 null.
 */
export function dosePriceLines(amount: Amount, doses: number): { perDose: string; total: string | null } {
  const perDose = formatWonRange(amount.min_price, amount.max_price)
  if (doses <= 1) return { perDose, total: null }
  return { perDose, total: `${doses}회 총 ${formatWonRange(amount.total_min_price, amount.total_max_price)}` }
}

/**
 * 접종 횟수를 반영한 가격을 한 줄로 쓴 문구.
 * - 1회 접종: '1회 접종 150,000원'
 * - 2회 접종: '1회 250,000원 · 2회 총 500,000원'
 */
export function formatDosePrice(amount: Amount, doses: number): string {
  const { perDose, total } = dosePriceLines(amount, doses)
  return total === null ? `1회 접종 ${perDose}` : `1회 ${perDose} · ${total}`
}

const seoulDateParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

function seoulYmd(iso: string): { year: string; month: string; day: string } {
  const parts = Object.fromEntries(
    seoulDateParts.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  )
  return { year: parts.year, month: parts.month, day: parts.day }
}

/** 수집 시각(ISO, 시간대 포함) → 한국 날짜 '2026.11.16' */
export function formatFetchedDate(iso: string): string {
  const { year, month, day } = seoulYmd(iso)
  return `${year}.${month}.${day}`
}

/** 수집 시각 → 페이지 제목용 '2026년 11월' */
export function formatFetchedMonth(iso: string): string {
  const { year, month } = seoulYmd(iso)
  return `${year}년 ${Number(month)}월`
}

/**
 * 가격 적용 시작일('YYYY-MM-DD', 시간대 없음) → '2026.09.03'
 * Date로 바꾸면 시간대 때문에 하루가 밀릴 수 있어서 문자열로만 다룬다.
 */
export function formatDay(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!match) throw new Error(`날짜 형식이 아님: ${ymd}`)
  return `${match[1]}.${match[2]}.${match[3]}`
}
