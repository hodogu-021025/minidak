import { Fragment } from 'react'

/**
 * 전화번호 문구. 줄은 하이픈 뒤에서만 바꾼다.
 *
 * 숫자 앞의 하이픈 뒤에서는 브라우저가 스스로 줄을 바꾸지 않아서, 번호가 칸보다 길면 넘친다
 * (병원 상세의 전화 버튼, 320px 화면에 글자 200%). 그렇다고 묶지 않으면 body의 overflow-wrap: anywhere 때문에
 * 숫자 중간('02-26 / 26-1114')에서 잘릴 수 있다. PriceText처럼 조각마다 묶고 조각 사이에 <wbr>을 둔다.
 * - '02-2626-1114' → '02-' '2626-' '1114' 사이에서만 바뀐다.
 */
export default function PhoneText({ phone }: { phone: string }) {
  return phone.split('-').map((part, i, parts) => {
    const last = i === parts.length - 1
    return (
      <Fragment key={i}>
        <span className="whitespace-nowrap">{last ? part : `${part}-`}</span>
        {!last && <wbr />}
      </Fragment>
    )
  })
}
