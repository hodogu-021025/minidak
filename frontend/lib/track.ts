/**
 * 이용 기록. 화면 조회와 행동 버튼 클릭을 백엔드의 POST /api/events/로 보낸다.
 *
 * - 브라우저가 백엔드를 직접 부른다. Next.js 서버를 거치면 방문자 IP가 바뀌어 호출 제한이 틀어진다.
 * - 기록이 실패해도 화면은 그대로 동작해야 한다. 응답을 기다리지 않고, 실패하면 버린다.
 * - 개인을 식별할 값은 보내지 않는다. 방문 ID는 브라우저에 저장한 무작위 값이다.
 *
 * 판별 함수는 저장소와 주소를 인자로 받는 순수 함수로 두고 따로 테스트한다.
 * 브라우저 전역(window, localStorage)은 맨 아래 track() 한 곳에서만 읽는다.
 */

export type EventKind =
  | 'view_home'
  | 'view_results'
  | 'view_hospital'
  | 'view_guide'
  | 'click_map'
  | 'click_call'
  | 'click_homepage'

/** 기록마다 다른 값. 방문 ID와 유입 경로는 track()이 채운다. */
export type EventInput = {
  kind: EventKind
  /** 백신 항목코드 */
  item?: string
  /** 시군구코드 */
  sggu?: string
  /** 병원 id */
  hospital?: number
}

export type EventPayload = EventInput & {
  visitor_id: string
  source: string
}

/** getItem/setItem/removeItem만 쓴다. 테스트에서는 가짜 저장소를 넣는다. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const STORAGE_KEYS = {
  /** localStorage: 익명 방문 ID */
  visitor: 'minidak.visitor',
  /** localStorage: 기록 제외 표시 */
  optOut: 'minidak.notrack',
  /** sessionStorage: 이 탭의 유입 경로 */
  source: 'minidak.source',
} as const

/** 백엔드가 받는 유입 경로 형식 (backend/prices/serializers.py의 TOKEN_PATTERN, 30자). */
const SOURCE_PATTERN = /^[a-z0-9_]{1,30}$/

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * 익명 방문 ID. 저장된 값이 있으면 그대로 쓰고, 없거나 형식이 깨졌으면 새로 만들어 저장한다.
 * 저장이 막힌 브라우저에서는 새 값을 돌려주기만 한다(그 페이지가 열려 있는 동안만 같은 값).
 */
export function visitorId(store: KeyValueStore, createId: () => string): string {
  const saved = store.getItem(STORAGE_KEYS.visitor)
  if (saved && UUID_PATTERN.test(saved)) return saved
  const id = createId()
  store.setItem(STORAGE_KEYS.visitor, id)
  return id
}

/** 무작위 UUID(v4). crypto.randomUUID가 없는 환경(보안 연결이 아닌 주소 등)도 처리한다. */
export function randomUuid(crypto: Pick<Crypto, 'getRandomValues'> & { randomUUID?: () => string }): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** 주소의 ?src= 값. 백엔드 형식에 맞지 않으면 null (그대로 보내면 400으로 기록 전체가 사라진다). */
export function sourceParam(search: string): string | null {
  const raw = new URLSearchParams(search).get('src')?.trim().toLowerCase()
  return raw && SOURCE_PATTERN.test(raw) ? raw : null
}

/** 주소 끝까지 맞춰 본다. 'google.evil.com'처럼 이름만 앞에 붙인 다른 사이트를 세지 않기 위해서다. */
const REFERRER_GROUPS: [string, RegExp][] = [
  ['naver', /(^|\.)naver\.(com|me)$/],
  ['google', /(^|\.)google\.(com|co\.[a-z]{2}|com\.[a-z]{2}|[a-z]{2})$/],
  ['daum', /(^|\.)daum\.net$/],
  ['kakao', /(^|\.)kakao\.com$/],
]

/**
 * 들어오기 전 사이트를 몇 가지로만 나눈다. 이전 주소 자체는 보내지 않는다.
 * - 이전 주소가 없으면 direct (주소 직접 입력, 즐겨찾기, 앱 안에서 연 링크 상당수)
 * - 우리 사이트면 internal (우리 페이지에서 새 탭으로 연 경우. direct로 세면 직접 방문이 부풀려진다)
 */
export function classifyReferrer(referrer: string, ownHost: string): string {
  if (!referrer) return 'direct'
  let host: string
  try {
    host = new URL(referrer).hostname.toLowerCase()
  } catch {
    return 'other'
  }
  if (host === ownHost.toLowerCase()) return 'internal'
  return REFERRER_GROUPS.find(([, pattern]) => pattern.test(host))?.[0] ?? 'other'
}

/**
 * 이 탭의 유입 경로. 탭에서 처음 한 번만 정하고 sessionStorage에 고정한다.
 * 고정하지 않으면 사이트 안에서 옮겨 다닐 때마다 이전 주소가 우리 사이트가 되어 값이 바뀐다.
 * 정하는 순서: 저장된 값 → 주소의 ?src= → 이전 사이트.
 */
export function resolveSource(session: KeyValueStore, search: string, referrer: string, ownHost: string): string {
  const saved = session.getItem(STORAGE_KEYS.source)
  if (saved && SOURCE_PATTERN.test(saved)) return saved
  const source = sourceParam(search) ?? classifyReferrer(referrer, ownHost)
  session.setItem(STORAGE_KEYS.source, source)
  return source
}

/**
 * 기록 제외 설정. ?notrack=1이면 이 브라우저에서 기록을 보내지 않고, ?notrack=0이면 다시 보낸다.
 * 주소에 값이 없으면 저장된 설정을 따른다. 제외 중이면 true.
 */
export function applyOptOut(local: KeyValueStore, search: string): boolean {
  const flag = new URLSearchParams(search).get('notrack')
  if (flag === '1') local.setItem(STORAGE_KEYS.optOut, '1')
  if (flag === '0') local.removeItem(STORAGE_KEYS.optOut)
  return local.getItem(STORAGE_KEYS.optOut) === '1'
}

const BOT_PATTERN = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|yeti|daumoa/i

/** 검색 수집기와 자동화 브라우저. 스크립트를 실행하는 수집기가 조회 수를 부풀리지 않게 거른다. */
export function isBot(userAgent: string, webdriver: boolean): boolean {
  return webdriver || BOT_PATTERN.test(userAgent)
}

/** 백엔드로 보낼 내용. 값이 없는 항목은 뺀다. */
export function eventPayload(input: EventInput, visitor: string, source: string): EventPayload {
  const payload: EventPayload = { visitor_id: visitor, kind: input.kind, source }
  if (input.item) payload.item = input.item
  if (input.sggu) payload.sggu = input.sggu
  if (input.hospital !== undefined) payload.hospital = input.hospital
  return payload
}

/** 브라우저가 기록을 보낼 백엔드 주소. 비어 있으면 기록을 보내지 않는다. 빌드할 때 코드에 박힌다. */
export function publicApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, '')
}

/** 저장소를 쓸 수 없는 브라우저(사생활 보호 모드 등)에서 대신 쓰는 메모리 저장소. */
function memoryStore(): KeyValueStore {
  const values = new Map<string, string>()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  }
}

/** 읽기나 쓰기에서 오류가 나면 메모리 저장소로 바꿔 쓰는 저장소. */
function safeStore(get: () => Storage): KeyValueStore {
  const fallback = memoryStore()
  const attempt = <T>(action: (store: KeyValueStore) => T): T => {
    try {
      return action(get())
    } catch {
      return action(fallback)
    }
  }
  return {
    getItem: (key) => attempt((store) => store.getItem(key)),
    setItem: (key, value) => attempt((store) => store.setItem(key, value)),
    removeItem: (key) => attempt((store) => store.removeItem(key)),
  }
}

let stores: { local: KeyValueStore; session: KeyValueStore } | null = null
let optOutNoticeShown = false

/**
 * 기록 하나를 보낸다. 브라우저에서만 부른다(이펙트나 클릭 처리 안).
 * 기록 제외 설정을 먼저 처리하므로, ?notrack=1로 들어온 첫 화면의 조회도 보내지 않는다.
 */
export function track(input: EventInput): void {
  if (typeof window === 'undefined') return
  stores ??= { local: safeStore(() => window.localStorage), session: safeStore(() => window.sessionStorage) }
  const { local, session } = stores
  const { search, hostname } = window.location

  if (applyOptOut(local, search)) {
    if (!optOutNoticeShown) {
      console.info('[minidak] 이 브라우저는 이용 기록에서 제외되어 있습니다. 다시 켜려면 ?notrack=0으로 접속하세요.')
      optOutNoticeShown = true
    }
    return
  }
  if (isBot(navigator.userAgent, navigator.webdriver === true)) return

  const base = publicApiBaseUrl()
  if (!base) return

  const payload = eventPayload(
    input,
    visitorId(local, () => randomUuid(window.crypto)),
    resolveSource(session, search, document.referrer, hostname),
  )
  try {
    fetch(`${base}/api/events/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      // 버튼을 누르고 바로 페이지를 떠나도 요청이 끝까지 가게 한다.
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {})
  } catch {
    // 기록 실패로 화면이 멈추면 안 된다.
  }
}
