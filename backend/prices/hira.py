"""심평원 비급여진료비정보조회서비스와 병원정보서비스 호출, 응답 정리.

안내 페이지: https://www.data.go.kr/data/15001700/openapi.do

응답은 XML로 받는다. JSON(`_type=json`)도 지원하지만 결과가 한 건이면 목록이
아닌 객체로 오고 코드 값이 숫자로 바뀌어서, 값이 항상 문자열인 XML이 다루기 쉽다.
"""

import logging
import re
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import date, datetime
from urllib.parse import urlsplit

import requests

logger = logging.getLogger(__name__)

BASE_URL = 'https://apis.data.go.kr/B551182/nonPaymentDamtInfoService'
# 병원정보서비스. 안내 페이지: https://www.data.go.kr/data/15001698/openapi.do
# 비급여 서비스와 인증키는 같지만 활용신청은 따로 해야 한다.
HOSP_INFO_URL = 'https://apis.data.go.kr/B551182/hospInfoServicev2'
PAGE_SIZE = 500
TIMEOUT_SECONDS = 60
MAX_ATTEMPTS = 3

# 병원 홈페이지 대신 심평원 주소가 들어 있는 경우가 있어 걸러낸다.
UNUSABLE_HOMEPAGE_HOSTS = ('hira.or.kr',)
# Hospital.homepage 컬럼 길이. 넘는 주소를 그대로 저장하려 하면 수집 전체가 실패한다.
MAX_HOMEPAGE_LENGTH = 500


class HiraError(Exception):
    """API 호출 실패. 메시지에 인증키가 들어가지 않게 한다."""


class HiraBusyError(HiraError):
    """서버가 잠시 바쁘다는 응답(resultCode 99). 같은 요청을 조금 뒤에 다시 하면 대개 된다.

    병원정보서비스에서 실제로 같은 요청이 99와 정상 응답을 번갈아 돌려준 적이 있다
    (메시지: "No resources currently available in pool dsOpenapi").
    """


BUSY_RESULT_CODE = '99'
# 대개 몇 초면 풀리지만 몇 분 가기도 한다(2026-12-23: 50초를 기다려도 안 되다가 몇 분 뒤에 받음).
BUSY_RETRY_DELAYS = (5, 15, 30, 60, 120)


@dataclass(frozen=True)
class PriceRow:
    ykiho: str
    name: str
    cl_cd: str
    cl_name: str
    sido_cd: str
    sido_name: str
    sggu_cd: str
    sggu_name: str
    homepage: str
    min_price: int
    max_price: int
    effective_from: date


def clean_homepage(raw):
    """병원 홈페이지 주소를 정리한다. 쓸 수 없으면 빈 문자열을 돌려준다."""
    url = (raw or '').strip()
    if not url:
        return ''
    if '://' not in url:
        url = 'http://' + url
    if len(url) > MAX_HOMEPAGE_LENGTH:
        return ''
    parts = urlsplit(url)
    host = (parts.hostname or '').lower()
    if parts.scheme not in ('http', 'https') or '.' not in host:
        return ''
    if any(host == h or host.endswith('.' + h) for h in UNUSABLE_HOMEPAGE_HOSTS):
        return ''
    return url


def _read_root(xml_text):
    """응답 XML을 읽고 오류 응답이면 HiraError를 낸다. 비급여와 병원정보 서비스가 같은 형식이다."""
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        raise HiraError(f'응답을 XML로 읽을 수 없음: {exc}') from None

    # 인증키 오류 등은 게이트웨이가 다른 구조로 응답한다.
    gateway_error = root.findtext('.//returnAuthMsg') or root.findtext('.//errMsg')
    if gateway_error:
        raise HiraError(f'API 오류: {gateway_error}')

    result_code = root.findtext('header/resultCode')
    if result_code != '00':
        message = root.findtext('header/resultMsg')
        error = HiraBusyError if result_code == BUSY_RESULT_CODE else HiraError
        raise error(f'API 오류: resultCode={result_code} {message}')
    return root


def _fetch_page(session, operation, params, parse, base_url=BASE_URL):
    """한 페이지를 받아 parse로 읽는다. 서버가 바쁘다고 하면 잠시 쉬고 다시 받는다."""
    for delay in (*BUSY_RETRY_DELAYS, None):
        try:
            return parse(_get(session, operation, params, base_url=base_url))
        except HiraBusyError:
            if delay is None:
                raise
            # 오래 기다리는 동안 멈춘 것처럼 보이지 않게 알린다.
            logger.warning('심평원 서버가 바쁨. %d초 뒤에 다시 받음', delay)
            time.sleep(delay)


def parse_page(xml_text):
    """한 페이지의 XML을 (행 목록, 전체 건수)로 바꾼다."""
    root = _read_root(xml_text)
    total = int(root.findtext('body/totalCount') or 0)
    try:
        rows = [_parse_item(item) for item in root.iterfind('body/items/item')]
    except ValueError as exc:
        # 가격이나 날짜가 예상한 형식이 아닌 행이 있으면 그 항목 전체를 실패로 처리한다.
        raise HiraError(f'응답 값을 해석할 수 없음: {exc}') from None
    return rows, total


def _parse_item(item):
    def text(tag):
        return (item.findtext(tag) or '').strip()

    return PriceRow(
        ykiho=text('ykiho'),
        name=text('yadmNm'),
        cl_cd=text('clCd'),
        cl_name=text('clCdNm'),
        sido_cd=text('sidoCd'),
        sido_name=text('sidoCdNm'),
        sggu_cd=text('sgguCd'),
        sggu_name=text('sgguCdNm'),
        homepage=clean_homepage(text('urlAddr')),
        min_price=int(text('minPrc')),
        max_price=int(text('maxPrc')),
        effective_from=datetime.strptime(text('adtFrDd'), '%Y%m%d').date(),
    )


def _fetch_all(session, operation, params, parse, label, base_url=BASE_URL):
    """끝 페이지까지 받아 행 목록으로 돌려준다. 비급여와 병원정보 서비스가 같은 방식으로 나눠 준다.

    받은 건수가 API가 알려준 전체 건수와 다르면 실패로 처리한다. 일부만 받은
    결과로 DB를 갱신하면 멀쩡한 값이 "사라진 것"으로 처리되기 때문이다.
    """
    rows = []
    page = 1
    while True:
        page_params = {**params, 'pageNo': page, 'numOfRows': PAGE_SIZE}
        page_rows, total = _fetch_page(session, operation, page_params, parse, base_url=base_url)
        rows.extend(page_rows)
        if not page_rows or len(rows) >= total:
            break
        page += 1

    if len(rows) != total:
        raise HiraError(f'{label}: 전체 {total}건 중 {len(rows)}건만 받음')
    return rows


def fetch_item_prices(service_key, item_code, sido_cd, session=None):
    """한 항목의 병원별 가격을 끝 페이지까지 받아 목록으로 돌려준다."""
    if not service_key:
        raise HiraError('HIRA_SERVICE_KEY가 설정되지 않음')
    params = {'ServiceKey': service_key, 'itemCd': item_code, 'sidoCd': sido_cd}
    return _fetch_all(session or requests.Session(), 'getNonPaymentItemHospList2', params, parse_page, item_code)


@dataclass(frozen=True)
class HospitalInfoRow:
    """병원정보서비스의 병원 한 곳. 비급여 API에 없는 주소, 전화번호, 좌표를 채우는 데 쓴다."""

    ykiho: str
    name: str
    sggu_cd: str
    address: str
    phone: str
    lat: float | None
    lng: float | None


# Hospital 컬럼 길이. 넘는 값은 저장이 실패하므로 버린다.
MAX_PHONE_LENGTH = 20
MAX_ADDRESS_LENGTH = 200
# 한국 땅을 넉넉히 감싸는 범위. 밖이면 좌표가 잘못 들어온 것으로 본다(0, 0이나 x와 y가 뒤바뀐 값).
LAT_RANGE = (33.0, 39.0)
LNG_RANGE = (124.0, 132.0)
# 시도코드별 지역번호. 병원정보서비스는 지역번호를 빼고 "2222-4888"처럼 주는 병원이 있다.
# 휴대폰에서는 지역번호 없이 걸리지 않으므로 붙인다. 지금은 서울만 받는다.
AREA_CODES = {'110000': '02'}
# 지역번호(02, 031 등) 뒤에 전국 대표번호(15xx~19xx-xxxx)가 붙은 숫자열. 대표번호만 꺼낸다.
NATIONWIDE_WITH_AREA_CODE = re.compile(r'0(?:2|[3-6][1-5])(1[5-9]\d{6})')


def clean_phone(raw, area_code=''):
    """전화번호를 정리한다. 숫자와 하이픈만 남기고, 숫자가 8개 미만이면 빈 문자열을 돌려준다.

    - 지역번호가 빠진 일반 전화(7~8자리이고 2~9로 시작)에는 area_code를 붙인다.
    - 전국 대표번호(15xx~19xx로 시작하는 8자리)는 지역번호 없이 건다. 병원정보서비스에는
      "02-1661-9991"처럼 지역번호를 붙여 둔 병원이 있어서(서울 42곳, 2026-11-24) 떼어 낸다.
    """
    phone = ''.join(ch for ch in (raw or '') if ch.isdigit() or ch == '-').strip('-')
    digits = ''.join(ch for ch in phone if ch.isdigit())
    nationwide = NATIONWIDE_WITH_AREA_CODE.fullmatch(digits)
    if nationwide:
        number = nationwide.group(1)
        return f'{number[:4]}-{number[4:]}'
    if area_code and len(digits) in (7, 8) and digits[0] in '23456789':
        phone = f'{area_code}-{phone}'
        digits = area_code + digits
    if len(digits) < 8 or len(phone) > MAX_PHONE_LENGTH:
        return ''
    return phone


def clean_address(raw):
    address = ' '.join((raw or '').split())
    return address if len(address) <= MAX_ADDRESS_LENGTH else ''


def _coordinate(raw, bounds):
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return None
    low, high = bounds
    return value if low <= value <= high else None


def parse_hospital_info_page(xml_text):
    """병원정보서비스 병원기본목록 한 페이지를 (행 목록, 전체 건수)로 바꾼다.

    안내 페이지에는 요청 항목만 있고 응답 항목 이름이 없다. 아래 이름(telno, addr, XPos, YPos)은
    2026-11-24에 실제 응답으로 확인했다. 값이 빈 항목은 태그째 빠져서 온다(홈페이지 hospUrl이 없는 병원에서 확인).
    그래서 한 페이지에 전화번호가 하나도 없는 것만으로는 형식이 바뀌었다고 볼 수 없다.
    받은 전체에 전화번호가 하나도 없을 때 멈추는 것은 수집 명령(sync_hospital_info)이 한다.
    """
    root = _read_root(xml_text)
    total = int(root.findtext('body/totalCount') or 0)
    items = list(root.iterfind('body/items/item'))

    def row(item):
        def text(tag):
            return (item.findtext(tag) or '').strip()

        return HospitalInfoRow(
            ykiho=text('ykiho'),
            name=text('yadmNm'),
            sggu_cd=text('sgguCd'),
            address=clean_address(text('addr')),
            phone=clean_phone(text('telno'), AREA_CODES.get(text('sidoCd'), '')),
            # XPos가 경도, YPos가 위도다.
            lat=_coordinate(text('YPos'), LAT_RANGE),
            lng=_coordinate(text('XPos'), LNG_RANGE),
        )

    return [row(item) for item in items], total


def fetch_hospital_info(service_key, sido_cd, cl_cd, session=None):
    """한 시도, 한 종별(예: 21 병원)의 병원기본목록을 끝 페이지까지 받는다.

    종별을 나누어 받는 것은 의원(서울에만 수천 곳)을 받지 않기 위해서다.
    """
    if not service_key:
        raise HiraError('HIRA_HOSPINFO_SERVICE_KEY와 HIRA_SERVICE_KEY가 모두 비어 있음')
    params = {'ServiceKey': service_key, 'sidoCd': sido_cd, 'clCd': cl_cd}
    return _fetch_all(
        session or requests.Session(),
        'getHospBasisList',
        params,
        parse_hospital_info_page,
        f'종별 {cl_cd}',
        base_url=HOSP_INFO_URL,
    )


def _get(session, operation, params, base_url=BASE_URL):
    last_problem = ''
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            response = session.get(f'{base_url}/{operation}', params=params, timeout=TIMEOUT_SECONDS)
        except requests.RequestException as exc:
            # 예외 메시지에는 인증키가 든 주소가 포함되므로 종류만 남긴다.
            last_problem = type(exc).__name__
        else:
            if response.status_code == 200:
                return response.text
            last_problem = f'HTTP {response.status_code}'
            if response.status_code in (401, 403):
                last_problem += ' (인증키가 맞는지, 이 서비스에 활용신청이 되어 있는지 확인)'
            if response.status_code < 500:
                break
        if attempt < MAX_ATTEMPTS:
            time.sleep(2 * attempt)
    raise HiraError(f'{operation} 호출 실패: {last_problem}')
