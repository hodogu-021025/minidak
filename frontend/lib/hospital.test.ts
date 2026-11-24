import { describe, expect, it } from 'vitest'

import type { HospitalItemPrice } from './api'
import {
  contactNote,
  contextFirst,
  contextBackLink,
  resultContextCodes,
  defaultBackLink,
  homepageUrl,
  hospitalDescription,
  hospitalTitle,
  mapSearchName,
  mapSearchQuery,
  mapSearchUrl,
  parseHospitalId,
  parseResultContext,
  shortAddress,
  shouldGoBack,
  telHref,
  vaccinePrices,
} from './hospital'
import { findDistrict, findVaccine } from './slugs'

function price(code: string, doses: number, perDose: number): HospitalItemPrice {
  return {
    item: { code, name: `${code}주`, category: '대상포진', doses },
    min_price: perDose,
    max_price: perDose,
    total_min_price: perDose * doses,
    total_max_price: perDose * doses,
    effective_from: '2026-09-03',
    fetched_at: '2026-11-16T15:52:00+09:00',
  }
}

const SHINGRIX = price('3Z5200303', 2, 250000)
const SKYZOSTER = price('3Z5200301', 1, 150000)
const ZOSTAVAX = price('3Z5200302', 1, 170000)

describe('병원 번호', () => {
  it('양의 정수만 받는다', () => {
    expect(parseHospitalId('134')).toBe(134)
    expect(parseHospitalId('1')).toBe(1)
  })

  it('그 밖의 값은 null이다', () => {
    for (const raw of ['', '0', '-1', '01', '1.5', '1e3', 'abc', '12a', ' 12', '１２', '1234567890']) {
      expect(parseHospitalId(raw)).toBeNull()
    }
  })
})

describe('백신별 가격', () => {
  it('화면의 백신 순서(가나다순)로 늘어놓는다', () => {
    const list = vaccinePrices([ZOSTAVAX, SHINGRIX, SKYZOSTER])
    expect(list.map((x) => x.vaccine.slug)).toEqual(['skyzoster', 'shingrix', 'zostavax'])
    expect(list[1].price).toBe(SHINGRIX)
  })

  it('대응표에 없는 백신은 빼고, 가격이 없으면 빈 목록이다', () => {
    expect(vaccinePrices([price('UNKNOWN', 1, 1000), SHINGRIX]).map((x) => x.vaccine.slug)).toEqual(['shingrix'])
    expect(vaccinePrices([])).toEqual([])
  })
})

describe('지도 검색용 이름', () => {
  it('법인 이름을 떼어 낸다', () => {
    const cases: [string, string][] = [
      ['의료법인 춘혜의료재단 명지춘혜재활병원', '명지춘혜재활병원'],
      ['의료법인에이치엠피의료재단녹십초요양병원', '녹십초요양병원'],
      ['의료법인성화의료재단  대한병원', '대한병원'],
      ['의료법인 우리아이들 의료재단 우리아이들병원', '우리아이들병원'],
      ['의료법인 청구성심병원', '청구성심병원'],
      ['(의)가산의료재단 광동병원', '광동병원'],
      ['건양의료재단 김안과병원', '김안과병원'],
      ['성심의료재단강동성심병원', '강동성심병원'],
      ['재단법인아산사회복지재단 서울아산병원', '서울아산병원'],
      ['금강아산병원(재단법인 아산사회복지재단)', '금강아산병원'],
      ['학교법인대진교육재단 제인병원', '제인병원'],
      ['학교법인가톨릭학원가톨릭대학교서울성모병원', '가톨릭대학교서울성모병원'],
    ]
    for (const [name, expected] of cases) expect(mapSearchName(name)).toBe(expected)
  })

  it('법인 설명이 아닌 괄호는 내용을 살린다', () => {
    expect(mapSearchName('학교법인 고려중앙학원 고려대학교의과대학부속병원(안암병원)')).toBe(
      '고려대학교의과대학부속병원 안암병원',
    )
  })

  it('법인 이름이 없는 이름은 그대로 둔다', () => {
    for (const name of [
      '광동병원',
      '서울대학교병원',
      '순천향대학교 부속 서울병원',
      '이화여자대학교의과대학부속서울병원',
      '한국보훈복지의료공단 중앙보훈병원',
      '9988병원',
    ]) {
      expect(mapSearchName(name)).toBe(name)
    }
  })

  it("학교법인이 아니면 '학원'을 법인 이름으로 보지 않는다", () => {
    expect(mapSearchName('한국원자력의학원원자력병원')).toBe('한국원자력의학원원자력병원')
  })

  it('떼어 내고 병원 이름이 남지 않으면 떼어 내지 않는다', () => {
    expect(mapSearchName('의료법인 가나의료재단')).toBe('가나의료재단')
  })
})

describe('지도 주소', () => {
  const hospital = { name: '(의)가산의료재단 광동병원', sido_name: '서울', sggu_name: '강남구' }

  it('검색어는 시도, 구, 정리한 이름 순이다', () => {
    expect(mapSearchQuery(hospital)).toBe('서울 강남구 광동병원')
  })

  it('검색어를 주소에 넣을 수 있게 바꾼다', () => {
    const url = mapSearchUrl({ ...hospital, name: '차&병원 100%' })
    expect(url.startsWith('https://map.kakao.com/link/search/')).toBe(true)
    expect(url).not.toMatch(/[ &]/)
    expect(decodeURIComponent(url.split('/search/')[1])).toBe('서울 강남구 차&병원 100%')
  })
})

describe('홈페이지와 전화', () => {
  it('http(s) 주소만 링크로 쓴다', () => {
    expect(homepageUrl('https://www.example.com')).toBe('https://www.example.com')
    expect(homepageUrl('http://example.com/a?b=1')).toBe('http://example.com/a?b=1')
    for (const bad of [null, '', 'www.example.com', 'javascript:alert(1)', 'https://exa mple.com', 'ftp://example.com']) {
      expect(homepageUrl(bad)).toBeNull()
    }
  })

  it('전화번호는 숫자만 남긴다', () => {
    expect(telHref('02-3284-7777')).toBe('tel:0232847777')
    expect(telHref('1522 7000')).toBe('tel:15227000')
    expect(telHref(null)).toBeNull()
    expect(telHref('없음')).toBeNull()
  })
})

describe('없는 연락처 안내', () => {
  it('없는 것만 골라 지도에서 찾으라고 알린다', () => {
    expect(contactNote({ phone: null, address: null })).toBe('전화번호와 주소는 지도에서 확인할 수 있습니다.')
    expect(contactNote({ phone: null, address: '서울 강남구 봉은사로' })).toBe('전화번호는 지도에서 확인할 수 있습니다.')
    expect(contactNote({ phone: '02-000-0000', address: null })).toBe('주소는 지도에서 확인할 수 있습니다.')
  })

  it('둘 다 있으면 안내하지 않는다', () => {
    expect(contactNote({ phone: '02-000-0000', address: '서울 강남구 봉은사로' })).toBeNull()
  })
})

describe('보다가 온 결과 화면', () => {
  it('백신과 구를 대응표에서 찾는다', () => {
    expect(parseResultContext('?item=shingrix&sggu=gangnam')).toEqual({
      vaccine: findVaccine('shingrix'),
      district: findDistrict('gangnam'),
    })
  })

  it('구가 없으면 서울 전체에서 온 것이다', () => {
    expect(parseResultContext('?item=shingrix')).toEqual({ vaccine: findVaccine('shingrix'), district: undefined })
  })

  it('모르는 값은 버린다. 백신을 모르면 구도 버린다', () => {
    expect(parseResultContext('')).toEqual({})
    expect(parseResultContext('?item=unknown&sggu=gangnam')).toEqual({})
    expect(parseResultContext('?sggu=gangnam')).toEqual({})
    expect(parseResultContext('?item=shingrix&sggu=bundang')).toEqual({
      vaccine: findVaccine('shingrix'),
      district: undefined,
    })
  })
})

describe('이용 기록에 붙일 코드', () => {
  it('꼬리표의 백신과 구를 백엔드 코드로 바꾼다', () => {
    expect(resultContextCodes('?item=shingrix&sggu=gangnam')).toEqual({ item: '3Z5200303', sggu: '110001' })
    expect(resultContextCodes('?item=zostavax')).toEqual({ item: '3Z5200302', sggu: undefined })
  })

  it('없거나 모르는 값이면 비운다', () => {
    expect(resultContextCodes('')).toEqual({ item: undefined, sggu: undefined })
    expect(resultContextCodes('?item=bad&sggu=gangnam')).toEqual({ item: undefined, sggu: undefined })
  })
})

describe('돌아가기 링크', () => {
  const hospital = { sggu_cd: '110001' }
  const prices = vaccinePrices([SHINGRIX, ZOSTAVAX])

  it('꼬리표가 없으면 이 병원의 구와 첫 백신의 목록으로 간다', () => {
    expect(defaultBackLink(hospital, prices)).toEqual({ href: '/shingrix/gangnam', label: '강남구 싱그릭스 가격 목록으로 돌아가기' })
    expect(contextBackLink({})).toBeNull()
  })

  it('꼬리표가 있으면 보다가 온 목록으로 간다', () => {
    expect(contextBackLink(parseResultContext('?item=zostavax&sggu=seocho'))).toEqual({
      href: '/zostavax/seocho',
      label: '서초구 조스타박스 가격 목록으로 돌아가기',
    })
  })

  it('꼬리표에 구가 없으면 서울 전체 목록으로 간다', () => {
    expect(contextBackLink(parseResultContext('?item=zostavax'))).toEqual({
      href: '/zostavax',
      label: '서울 조스타박스 가격 목록으로 돌아가기',
    })
  })

  it('가격이 없는 병원은 홈으로 간다', () => {
    expect(defaultBackLink(hospital, [])).toEqual({ href: '/', label: '처음 화면으로 돌아가기' })
  })

  it('병원의 구가 대응표에 없으면 서울 전체 목록으로 간다', () => {
    expect(defaultBackLink({ sggu_cd: '410001' }, prices)).toEqual({ href: '/shingrix', label: '서울 싱그릭스 가격 목록으로 돌아가기' })
  })
})

describe('페이지 제목과 설명', () => {
  const hospital = { name: '광동병원', sido_name: '서울', sggu_name: '강남구' }

  it('제목에 구와 병원 이름이 들어간다', () => {
    expect(hospitalTitle(hospital)).toBe('강남구 광동병원 대상포진 예방접종 가격')
    // 이름이 같은 병원도 구가 다르면 제목이 다르다.
    expect(hospitalTitle({ name: '서울병원', sggu_name: '송파구' })).not.toBe(
      hospitalTitle({ name: '서울병원', sggu_name: '은평구' }),
    )
  })

  it('설명에 백신별 가격이 들어간다', () => {
    expect(hospitalDescription(hospital, vaccinePrices([SHINGRIX, SKYZOSTER]))).toBe(
      '서울 강남구 광동병원의 대상포진 예방접종 가격. 스카이조스터 1회 접종 150,000원, 싱그릭스 1회 250,000원 · 2회 총 500,000원. 건강보험심사평가원 공개 자료.',
    )
  })

  it('가격이 없으면 없다고 쓴다', () => {
    expect(hospitalDescription(hospital, [])).toBe(
      '서울 강남구 광동병원: 지금은 보고된 대상포진 예방접종 가격이 없습니다.',
    )
  })
})

describe('돌아가기를 뒤로 가기로 처리할지', () => {
  const origin = 'https://minidak.example'

  it('바로 앞 페이지가 그 목록이면 뒤로 간다', () => {
    expect(shouldGoBack('/skyzoster/gangnam', `${origin}/skyzoster/gangnam`, origin)).toBe(true)
  })

  it('앞 페이지 주소의 꼬리표는 따지지 않는다', () => {
    expect(shouldGoBack('/skyzoster', `${origin}/skyzoster?src=naver&notrack=0`, origin)).toBe(true)
  })

  it('앞 페이지가 다른 목록이나 홈이면 링크대로 새로 연다', () => {
    expect(shouldGoBack('/skyzoster/gangnam', `${origin}/skyzoster`, origin)).toBe(false)
    expect(shouldGoBack('/skyzoster/gangnam', `${origin}/shingrix/gangnam`, origin)).toBe(false)
    expect(shouldGoBack('/skyzoster/gangnam', `${origin}/`, origin)).toBe(false)
  })

  it('앞 페이지를 모르거나 다른 사이트면 링크대로 새로 연다', () => {
    expect(shouldGoBack('/skyzoster/gangnam', null, origin)).toBe(false)
    expect(shouldGoBack('/skyzoster/gangnam', 'https://other.example/skyzoster/gangnam', origin)).toBe(false)
    expect(shouldGoBack('/skyzoster/gangnam', 'not a url', origin)).toBe(false)
  })
})

describe('짧은 주소', () => {
  it('첫 쉼표 앞의 도로명 주소만 쓴다', () => {
    expect(shortAddress('서울특별시 영등포구 경인로 841, 서울영등포동4가우체국 2,6,7,9~11층 (영등포동4가)')).toBe(
      '서울특별시 영등포구 경인로 841',
    )
    expect(shortAddress('서울특별시 강남구 봉은사로 612, (삼성동)')).toBe('서울특별시 강남구 봉은사로 612')
  })

  it('쉼표가 없으면 끝의 괄호만 뗀다', () => {
    expect(shortAddress('서울특별시 중구 을지로 245 (을지로6가)')).toBe('서울특별시 중구 을지로 245')
    expect(shortAddress('서울특별시 중구 을지로 245')).toBe('서울특별시 중구 을지로 245')
  })
})

describe('보다가 온 백신을 맨 앞으로', () => {
  const items = [{ slug: 'skyzoster' }, { slug: 'shingrix' }, { slug: 'zostavax' }]

  it('보다가 온 백신을 맨 앞에 두고 나머지는 원래 순서', () => {
    expect(contextFirst(items, 'zostavax').map((i) => i.slug)).toEqual(['zostavax', 'skyzoster', 'shingrix'])
  })

  it('없거나 모르는 백신이면 원래 순서', () => {
    expect(contextFirst(items, undefined).map((i) => i.slug)).toEqual(['skyzoster', 'shingrix', 'zostavax'])
    expect(contextFirst(items, 'nope').map((i) => i.slug)).toEqual(['skyzoster', 'shingrix', 'zostavax'])
  })
})
