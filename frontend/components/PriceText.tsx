import { Fragment } from 'react'

/**
 * 금액 문구. 줄은 띄어쓰기와 범위의 물결표 뒤에서만 바꾼다.
 *
 * 금액을 통째로 한 줄에 묶으면 큰 글자나 좁은 화면에서 화면 밖으로 넘친다. 묶지 않으면 브라우저가
 * 숫자 중간('200,0 / 00원')에서 자를 수 있다(body의 overflow-wrap: anywhere). 조각마다 묶고
 * 물결표 뒤에 줄바꿈 자리(<wbr>)를 두면 둘 다 피한다.
 * - '2회 총 400,000~500,000원' → '2회' '총' '400,000~' '500,000원' 사이에서만 바뀐다.
 *
 * <wbr>은 묶은(nowrap) 조각 안에서는 효과가 없으므로 조각 사이에 둔다.
 */
export default function PriceText({ text }: { text: string }) {
  return text.split(' ').map((word, w) => (
    <Fragment key={w}>
      {w > 0 && ' '}
      {word.split('~').map((part, p, parts) => {
        const last = p === parts.length - 1
        return (
          <Fragment key={p}>
            <span className="whitespace-nowrap">{last ? part : `${part}~`}</span>
            {!last && <wbr />}
          </Fragment>
        )
      })}
    </Fragment>
  ))
}
