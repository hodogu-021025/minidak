/** 병원 상세 화면에서 쓰는 계산. 화면 부품과 떼어 두어 따로 테스트한다. */

import type { HospitalDetail, HospitalItemPrice } from './api'
import { formatDosePrice } from './format'
import {
  VACCINES,
  districtByCode,
  findDistrict,
  findVaccine,
  resultPath,
  type District,
  type Vaccine,
} from './slugs'

/** 주소의 병원 번호. 양의 정수가 아니면 null (없는 페이지로 처리한다). */
export function parseHospitalId(raw: string): number | null {
  return /^[1-9][0-9]{0,8}$/.test(raw) ? Number(raw) : null
}

export type VaccinePrice = {
  vaccine: Vaccine
  price: HospitalItemPrice
}

/** 병원이 보고한 가격을 화면의 백신 순서(대응표 순)로 늘어놓는다. 대응표에 없는 백신은 뺀다. */
export function vaccinePrices(prices: readonly HospitalItemPrice[]): VaccinePrice[] {
  return VACCINES.flatMap((vaccine) => {
    const price = prices.find((p) => p.item.code === vaccine.code)
    return price ? [{ vaccine, price }] : []
  })
}

/**
 * 지도에서 찾을 때 쓰는 병원 이름. 심평원에 보고된 이름에서 법인 이름을 떼어 낸다.
 *
 * 화면에는 보고된 이름을 그대로 보여주고, 이 이름은 지도 검색어에만 쓴다.
 * 법인 이름이 붙은 채로는 지도가 병원을 찾지 못한다 (2026-11-18 카카오맵에서 확인).
 * - '의료법인 춘혜의료재단 명지춘혜재활병원' → '명지춘혜재활병원'
 * - '(의)가산의료재단 광동병원' → '광동병원'
 * - '금강아산병원(재단법인 아산사회복지재단)' → '금강아산병원'
 * - '학교법인 고려중앙학원 고려대학교의과대학부속병원(안암병원)' → '고려대학교의과대학부속병원 안암병원'
 */
export function mapSearchName(name: string): string {
  // 괄호 안이 법인 설명이면 버리고, 그 밖의 괄호(분원 이름)는 내용을 살린다.
  let text = name.replace(/\(([^)]*)\)/g, (_, inner: string) =>
    /법인|재단/.test(inner) || inner.trim() === '의' ? ' ' : ` ${inner} `,
  )
  const school = /^\s*학교법인/.test(text)
  text = text.replace(/^\s*(의료법인|재단법인|학교법인|사회복지법인)\s*/, '')
  // '…재단'까지가 법인 이름이다(학교법인은 '…학원'까지). 그 뒤에 병원 이름이 남을 때만 떼어 낸다.
  // '학원'을 학교법인일 때만 보는 것은 '한국원자력의학원'처럼 기관 이름에 들어 있는 경우가 있어서다.
  const owner = school ? /^.*(?:재단|학원)\s*(.*병원.*)$/ : /^.*재단\s*(.*병원.*)$/
  const afterOwner = owner.exec(text)
  if (afterOwner) text = afterOwner[1]
  return text.replace(/\s+/g, ' ').trim()
}

/** 지도 검색어. 같은 이름의 병원이 여러 구에 있어서 시도와 구를 앞에 붙인다. */
export function mapSearchQuery(hospital: Pick<HospitalDetail, 'name' | 'sido_name' | 'sggu_name'>): string {
  return `${hospital.sido_name} ${hospital.sggu_name} ${mapSearchName(hospital.name)}`
}

/**
 * 카카오맵 검색 결과 주소. 좌표로 위치만 찍는 대신 검색 결과로 보낸다. 검색 결과에 병원 정보(전화, 사진, 후기)가 함께 나온다.
 * 형식은 카카오맵이 공개한 링크 형식(/link/search/검색어)이다.
 */
export function mapSearchUrl(hospital: Pick<HospitalDetail, 'name' | 'sido_name' | 'sggu_name'>): string {
  return `https://map.kakao.com/link/search/${encodeURIComponent(mapSearchQuery(hospital))}`
}

/** 병원 홈페이지 주소. http(s) 주소만 링크로 쓴다. */
export function homepageUrl(homepage: string | null): string | null {
  return homepage !== null && /^https?:\/\/\S+$/i.test(homepage) ? homepage : null
}

/** 전화 걸기 주소. 숫자만 남긴다. 숫자가 없으면 null. */
export function telHref(phone: string | null): string | null {
  const digits = phone?.replace(/[^0-9]/g, '') ?? ''
  return digits ? `tel:${digits}` : null
}

/**
 * 화면에 없는 연락처를 어디서 찾을 수 있는지 알리는 문장. 둘 다 있으면 null.
 * 지도 검색 결과에는 전화번호와 주소가 나온다 (2026-11-18 카카오맵, 271곳 중 270곳에서 확인).
 */
export function contactNote(hospital: Pick<HospitalDetail, 'phone' | 'address'>): string | null {
  const missing = [hospital.phone ? null : '전화번호', hospital.address ? null : '주소'].filter(Boolean)
  if (missing.length === 0) return null
  return `${missing.join('와 ')}는 지도에서 확인할 수 있습니다.`
}

export type ResultContext = {
  vaccine?: Vaccine
  district?: District
}

/**
 * 주소의 꼬리표(?item=shingrix&sggu=gangnam)에서 어떤 결과 화면을 보다가 왔는지 읽는다.
 * 대응표에 없는 값은 버린다. 구만 있고 백신이 없으면 어느 목록인지 알 수 없으므로 구도 버린다.
 */
export function parseResultContext(search: string): ResultContext {
  const params = new URLSearchParams(search)
  const vaccine = findVaccine(params.get('item') ?? '')
  if (!vaccine) return {}
  return { vaccine, district: findDistrict(params.get('sggu') ?? '') }
}

/** 꼬리표에서 읽은 백신과 구의 백엔드 코드. 이용 기록에 붙인다. 없거나 대응표에 없으면 undefined. */
export function resultContextCodes(search: string): { item?: string; sggu?: string } {
  const { vaccine, district } = parseResultContext(search)
  return { item: vaccine?.code, sggu: district?.code }
}

export type BackLink = {
  href: string
  label: string
}

/**
 * 돌아가기 링크를 브라우저의 뒤로 가기로 처리할지. 바로 앞 페이지(previousUrl)가 링크가 가리키는 목록일 때만 그렇다.
 *
 * 링크로 목록을 새로 열면 목록 맨 위에서 시작한다(서울 전체 131곳에서 61번째를 보다 왔다면 7,000px 위).
 * 뒤로 가기는 보던 자리와 고른 칸을 그대로 돌려준다. 앞 페이지가 다른 곳(홈, 다른 목록, 다른 사이트)이거나
 * 알 수 없으면(공유 링크로 바로 들어옴, Navigation API가 없는 브라우저) 링크대로 새로 연다.
 * 주소의 꼬리표(?src=, ?notrack=)는 목록 내용과 상관없으므로 경로만 비교한다.
 */
export function shouldGoBack(href: string, previousUrl: string | null, origin: string): boolean {
  if (!previousUrl) return false
  try {
    const previous = new URL(previousUrl)
    const target = new URL(href, origin)
    return previous.origin === target.origin && previous.pathname === target.pathname
  } catch {
    return false
  }
}

function listLink(vaccine: Vaccine, district?: District): BackLink {
  return {
    href: resultPath(vaccine, district),
    label: `${district ? district.name : '서울'} ${vaccine.label} 가격 목록으로 돌아가기`,
  }
}

/** 보다가 온 가격 목록으로 돌아가는 링크. 구가 없으면 서울 전체 목록. 꼬리표가 없으면 null. */
export function contextBackLink(context: ResultContext): BackLink | null {
  return context.vaccine ? listLink(context.vaccine, context.district) : null
}

/**
 * 꼬리표 없이 들어왔을 때의 돌아가기 링크. 미리 만든 HTML에는 이 링크가 들어간다.
 * 이 병원의 구와, 이 병원이 보고한 첫 백신의 목록으로 보낸다. 가격이 없는 병원이면 홈으로 보낸다.
 */
export function defaultBackLink(
  hospital: Pick<HospitalDetail, 'sggu_cd'>,
  prices: readonly VaccinePrice[],
): BackLink {
  const vaccine = prices[0]?.vaccine
  if (!vaccine) return { href: '/', label: '처음 화면으로 돌아가기' }
  return listLink(vaccine, districtByCode(hospital.sggu_cd))
}

/**
 * 페이지 제목. 예: '강남구 광동병원 대상포진 예방접종 가격'
 * 구 이름을 붙인다. 이름이 같은 병원이 여러 구에 있어서(서울병원, 우리들병원 등) 이름만 쓰면
 * 검색 결과와 공유 미리보기에서 서로 구분되지 않는다.
 */
export function hospitalTitle(hospital: Pick<HospitalDetail, 'name' | 'sggu_name'>): string {
  return `${hospital.sggu_name} ${hospital.name} 대상포진 예방접종 가격`
}

/** 검색 결과와 공유 미리보기에 쓰는 한 문장. */
export function hospitalDescription(
  hospital: Pick<HospitalDetail, 'name' | 'sido_name' | 'sggu_name'>,
  prices: readonly VaccinePrice[],
): string {
  const place = `${hospital.sido_name} ${hospital.sggu_name} ${hospital.name}`
  if (prices.length === 0) return `${place}: 지금은 보고된 대상포진 예방접종 가격이 없습니다.`
  const list = prices
    .map(({ vaccine, price }) => `${vaccine.label} ${formatDosePrice(price, price.item.doses)}`)
    .join(', ')
  return `${place}의 대상포진 예방접종 가격. ${list}. 건강보험심사평가원 공개 자료.`
}

/**
 * 화면에 쓸 짧은 주소. 첫 쉼표 앞(도로명 주소)만 쓴다.
 * 예: '서울특별시 영등포구 경인로 841, 서울영등포동4가우체국 2,6,7,9~11층 (영등포동4가)' → '서울특별시 영등포구 경인로 841'
 * 건물 이름, 층, 괄호 속 동 이름은 지도에서 볼 수 있다. 서울 271곳 모두 쉼표가 있고 쉼표 앞에 도로명과 번호가 있다(2026-11-24).
 */
export function shortAddress(address: string): string {
  return address.split(',')[0].replace(/\s*\([^)]*\)\s*$/, '').trim()
}

/**
 * 보다가 온 백신을 맨 앞으로 옮긴 순서. 나머지는 원래 순서(가나다순)를 지킨다.
 * 보다가 온 백신이 없거나 목록에 없으면 원래 순서 그대로.
 */
export function contextFirst<T extends { slug: string }>(items: readonly T[], slug: string | undefined): T[] {
  const first = items.find((item) => item.slug === slug)
  return first ? [first, ...items.filter((item) => item !== first)] : [...items]
}
