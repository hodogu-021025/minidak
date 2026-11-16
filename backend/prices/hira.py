"""심평원 비급여진료비정보조회서비스 호출과 응답 정리.

안내 페이지: https://www.data.go.kr/data/15001700/openapi.do

응답은 XML로 받는다. JSON(`_type=json`)도 지원하지만 결과가 한 건이면 목록이
아닌 객체로 오고 코드 값이 숫자로 바뀌어서, 값이 항상 문자열인 XML이 다루기 쉽다.
"""

import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import date, datetime
from urllib.parse import urlsplit

import requests

BASE_URL = 'https://apis.data.go.kr/B551182/nonPaymentDamtInfoService'
PAGE_SIZE = 500
TIMEOUT_SECONDS = 60
MAX_ATTEMPTS = 3

# 병원 홈페이지 대신 심평원 주소가 들어 있는 경우가 있어 걸러낸다.
UNUSABLE_HOMEPAGE_HOSTS = ('hira.or.kr',)
# Hospital.homepage 컬럼 길이. 넘는 주소를 그대로 저장하려 하면 수집 전체가 실패한다.
MAX_HOMEPAGE_LENGTH = 500


class HiraError(Exception):
    """API 호출 실패. 메시지에 인증키가 들어가지 않게 한다."""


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


def parse_page(xml_text):
    """한 페이지의 XML을 (행 목록, 전체 건수)로 바꾼다."""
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
        raise HiraError(f'API 오류: resultCode={result_code} {message}')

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


def fetch_item_prices(service_key, item_code, sido_cd, session=None):
    """한 항목의 병원별 가격을 끝 페이지까지 받아 목록으로 돌려준다.

    받은 건수가 API가 알려준 전체 건수와 다르면 실패로 처리한다. 일부만 받은
    결과로 DB를 갱신하면 멀쩡한 가격이 "사라진 것"으로 처리되기 때문이다.
    """
    if not service_key:
        raise HiraError('HIRA_SERVICE_KEY가 설정되지 않음')
    session = session or requests.Session()

    rows = []
    page = 1
    while True:
        params = {
            'ServiceKey': service_key,
            'itemCd': item_code,
            'sidoCd': sido_cd,
            'pageNo': page,
            'numOfRows': PAGE_SIZE,
        }
        page_rows, total = parse_page(_get(session, 'getNonPaymentItemHospList2', params))
        rows.extend(page_rows)
        if not page_rows or len(rows) >= total:
            break
        page += 1

    if len(rows) != total:
        raise HiraError(f'{item_code}: 전체 {total}건 중 {len(rows)}건만 받음')
    return rows


def _get(session, operation, params):
    last_problem = ''
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            response = session.get(f'{BASE_URL}/{operation}', params=params, timeout=TIMEOUT_SECONDS)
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
