/**
 * 주소에 쓰는 영문 이름과 백엔드 코드의 대응표.
 *
 * 미리 만들 페이지 목록은 여기서 뽑는다. 백엔드의 구 목록은 가격이 있는 구만 돌려주므로,
 * 그걸 쓰면 가격이 없는 구의 "0건 화면"이 404가 된다.
 *
 * 구 코드와 이름은 2026-11-16에 실제 DB(심평원 데이터)에서 뽑았다. 손으로 옮겨 적지 않는다.
 */

export type Vaccine = {
  slug: string
  /** 심평원 비급여 항목코드 */
  code: string
  /** 화면과 페이지 제목에 쓰는 짧은 이름 */
  label: string
}

export type District = {
  slug: string
  /** 심평원 시군구코드 */
  code: string
  name: string
}

/**
 * 가나다순으로 둔다. 화면의 백신 칸이 이 순서로 나오는데, 특정 백신을 앞에 두면
 * 그 백신을 권하는 것처럼 보인다.
 */
export const VACCINES: readonly Vaccine[] = [
  { slug: 'skyzoster', code: '3Z5200301', label: '스카이조스터' },
  { slug: 'shingrix', code: '3Z5200303', label: '싱그릭스' },
  { slug: 'zostavax', code: '3Z5200302', label: '조스타박스' },
]

/** 서울 25개 구. 화면에 보여줄 때 쓰도록 가나다순으로 둔다. */
export const DISTRICTS: readonly District[] = [
  { slug: 'gangnam', code: '110001', name: '강남구' },
  { slug: 'gangdong', code: '110002', name: '강동구' },
  { slug: 'gangbuk', code: '110024', name: '강북구' },
  { slug: 'gangseo', code: '110003', name: '강서구' },
  { slug: 'gwanak', code: '110004', name: '관악구' },
  { slug: 'gwangjin', code: '110023', name: '광진구' },
  { slug: 'guro', code: '110005', name: '구로구' },
  { slug: 'geumcheon', code: '110025', name: '금천구' },
  { slug: 'nowon', code: '110022', name: '노원구' },
  { slug: 'dobong', code: '110006', name: '도봉구' },
  { slug: 'dongdaemun', code: '110007', name: '동대문구' },
  { slug: 'dongjak', code: '110008', name: '동작구' },
  { slug: 'mapo', code: '110009', name: '마포구' },
  { slug: 'seodaemun', code: '110010', name: '서대문구' },
  { slug: 'seocho', code: '110021', name: '서초구' },
  { slug: 'seongdong', code: '110011', name: '성동구' },
  { slug: 'seongbuk', code: '110012', name: '성북구' },
  { slug: 'songpa', code: '110018', name: '송파구' },
  { slug: 'yangcheon', code: '110020', name: '양천구' },
  { slug: 'yeongdeungpo', code: '110013', name: '영등포구' },
  { slug: 'yongsan', code: '110014', name: '용산구' },
  { slug: 'eunpyeong', code: '110015', name: '은평구' },
  { slug: 'jongno', code: '110016', name: '종로구' },
  { slug: 'jung', code: '110017', name: '중구' },
  { slug: 'jungnang', code: '110019', name: '중랑구' },
]

export function findVaccine(slug: string): Vaccine | undefined {
  return VACCINES.find((v) => v.slug === slug)
}

export function findDistrict(slug: string): District | undefined {
  return DISTRICTS.find((d) => d.slug === slug)
}

export function vaccineByCode(code: string): Vaccine | undefined {
  return VACCINES.find((v) => v.code === code)
}

export function districtByCode(code: string): District | undefined {
  return DISTRICTS.find((d) => d.code === code)
}

/**
 * 구 고르기 페이지 주소의 마지막 부분. /싱그릭스/강남구 같은 결과 주소와 같은 자리에 오므로
 * 구 이름(DISTRICTS의 slug)과 겹치면 안 된다(slugs.test.ts에서 확인).
 */
export const DISTRICT_PICKER_SEGMENT = 'districts'

/** 구 고르기 페이지의 주소. 홈에서 백신을 누르면 여기로 온다. */
export function districtPickerPath(vaccine: Pick<Vaccine, 'slug'>): string {
  return `/${vaccine.slug}/${DISTRICT_PICKER_SEGMENT}`
}

/** 결과 페이지의 주소. 구를 빼면 서울 전체. */
export function resultPath(vaccine: Pick<Vaccine, 'slug'>, district?: Pick<District, 'slug'>): string {
  return district ? `/${vaccine.slug}/${district.slug}` : `/${vaccine.slug}`
}
