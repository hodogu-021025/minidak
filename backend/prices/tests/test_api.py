import uuid
from datetime import UTC, date, datetime

from django.conf import settings
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from prices.models import Event, Hospital, Item, Price

FETCHED = datetime(2026, 11, 16, 6, 0, tzinfo=UTC)
GANGNAM, SEOCHO = '110001', '110021'
SHINGRIX_JSON = {'code': '3Z5200303', 'name': '싱그릭스주', 'category': '대상포진', 'doses': 2}


def make_hospital(name, sggu_cd=GANGNAM, sggu_name='강남구', **extra):
    values = {
        'ykiho': f'YK-{name}',
        'name': name,
        'cl_cd': '21',
        'cl_name': '병원',
        'sido_cd': '110000',
        'sido_name': '서울',
        'sggu_cd': sggu_cd,
        'sggu_name': sggu_name,
    }
    values.update(extra)
    return Hospital.objects.create(**values)


def make_price(hospital, item, min_price, max_price=None, fetched_at=FETCHED):
    return Price.objects.create(
        hospital=hospital,
        item=item,
        min_price=min_price,
        max_price=max_price or min_price,
        effective_from=date(2026, 9, 3),
        fetched_at=fetched_at,
    )


class ApiTestBase(APITestCase):
    def setUp(self):
        # 초기 백신 3종은 마이그레이션이 넣어 둔다.
        self.shingrix = Item.objects.get(code='3Z5200303')  # 2회 접종
        self.skyzoster = Item.objects.get(code='3Z5200301')  # 1회 접종


class ItemListTests(ApiTestBase):
    def test_lists_active_items(self):
        self.skyzoster.is_active = False
        self.skyzoster.save()

        response = self.client.get('/api/items/')

        self.assertEqual(response.status_code, 200)
        self.assertEqual([i['code'] for i in response.json()], ['3Z5200302', '3Z5200303'])
        self.assertEqual(response.json()[1], SHINGRIX_JSON)

    def test_success_response_allows_cache(self):
        response = self.client.get('/api/items/')
        self.assertIn('max-age=3600', response['Cache-Control'])
        self.assertIn('public', response['Cache-Control'])


class DistrictListTests(ApiTestBase):
    def test_counts_hospitals_per_district(self):
        make_price(make_hospital('가'), self.shingrix, 200000)
        make_price(make_hospital('나'), self.shingrix, 210000)
        make_price(make_hospital('다', SEOCHO, '서초구'), self.shingrix, 220000)
        make_price(make_hospital('라', SEOCHO, '서초구'), self.skyzoster, 150000)

        response = self.client.get('/api/districts/', {'item': '3Z5200303'})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['item']['code'], '3Z5200303')
        self.assertEqual(
            response.json()['districts'],
            [
                {'sggu_cd': GANGNAM, 'sggu_name': '강남구', 'count': 2},
                {'sggu_cd': SEOCHO, 'sggu_name': '서초구', 'count': 1},
            ],
        )

    def test_missing_item_is_400(self):
        response = self.client.get('/api/districts/')
        self.assertEqual(response.status_code, 400)
        self.assertNotIn('Cache-Control', response)

    def test_unknown_item_is_404(self):
        self.assertEqual(self.client.get('/api/districts/', {'item': 'NOPE'}).status_code, 404)


class PriceListTests(ApiTestBase):
    def get(self, **params):
        return self.client.get('/api/prices/', {'item': '3Z5200303', **params})

    def test_sorted_by_price_with_totals_and_summary(self):
        make_price(make_hospital('다병원'), self.shingrix, 250000)
        make_price(make_hospital('가병원', homepage='https://a.example.kr'), self.shingrix, 180000)
        make_price(make_hospital('나병원'), self.shingrix, 200000, max_price=250000)

        response = self.get(sggu=GANGNAM)

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body['item'], SHINGRIX_JSON)
        self.assertEqual(
            body['summary'],
            {
                'count': 3, 'min': 180000, 'median': 200000, 'max': 250000,
                'total_min': 360000, 'total_median': 400000, 'total_max': 500000,
            },
        )
        self.assertEqual(body['fetched_at'], '2026-11-16T15:00:00+09:00')
        self.assertEqual([h['name'] for h in body['hospitals']], ['가병원', '나병원', '다병원'])

        first, second = body['hospitals'][0], body['hospitals'][1]
        self.assertEqual(
            set(first),
            {
                'id', 'name', 'cl_cd', 'cl_name', 'sggu_cd', 'sggu_name',
                'min_price', 'max_price', 'total_min_price', 'total_max_price', 'effective_from',
                'has_homepage', 'has_phone', 'has_location',
            },
        )
        flags = (first['has_homepage'], first['has_phone'], first['has_location'])
        self.assertEqual(flags, (True, False, False))
        self.assertEqual(
            (second['min_price'], second['max_price'], second['total_min_price'], second['total_max_price']),
            (200000, 250000, 400000, 500000),
        )

    def test_one_dose_item_total_equals_price(self):
        make_price(make_hospital('가병원'), self.skyzoster, 150000)
        body = self.client.get('/api/prices/', {'item': '3Z5200301'}).json()
        self.assertEqual(body['hospitals'][0]['total_min_price'], 150000)
        self.assertEqual(body['summary']['total_median'], 150000)

    def test_median_uses_lower_middle_value_for_even_count(self):
        for name, price in [('가', 180000), ('나', 200000), ('다', 230000), ('라', 250000)]:
            make_price(make_hospital(name), self.shingrix, price)

        self.assertEqual(self.get().json()['summary']['median'], 200000)

    def test_same_price_is_ordered_by_name(self):
        make_price(make_hospital('하병원'), self.shingrix, 200000)
        make_price(make_hospital('가병원'), self.shingrix, 200000)
        self.assertEqual([h['name'] for h in self.get().json()['hospitals']], ['가병원', '하병원'])

    def test_without_district_returns_all(self):
        make_price(make_hospital('가'), self.shingrix, 200000)
        make_price(make_hospital('나', SEOCHO, '서초구'), self.shingrix, 210000)
        self.assertEqual(self.get().json()['summary']['count'], 2)
        self.assertEqual(self.get(sggu=SEOCHO).json()['summary']['count'], 1)

    def test_empty_district_has_null_summary_but_keeps_fetch_time(self):
        make_price(make_hospital('가'), self.shingrix, 200000)

        body = self.get(sggu=SEOCHO).json()

        self.assertEqual(body['hospitals'], [])
        self.assertEqual(body['summary']['count'], 0)
        self.assertTrue(all(body['summary'][k] is None for k in body['summary'] if k != 'count'))
        self.assertEqual(body['fetched_at'], '2026-11-16T15:00:00+09:00')

    def test_fetch_time_is_null_only_when_item_has_no_data(self):
        self.assertIsNone(self.get().json()['fetched_at'])

    def test_fetch_time_is_latest_of_item(self):
        later = datetime(2026, 11, 17, 6, 0, tzinfo=UTC)
        make_price(make_hospital('가'), self.shingrix, 200000)
        make_price(make_hospital('나', SEOCHO, '서초구'), self.shingrix, 210000, fetched_at=later)
        self.assertEqual(self.get(sggu=GANGNAM).json()['fetched_at'], '2026-11-17T15:00:00+09:00')

    def test_invalid_district_format_is_400(self):
        for sggu in ['gangnam', '11000', '١١٠٠٠١', '１１０００１']:
            with self.subTest(sggu):
                self.assertEqual(self.get(sggu=sggu).status_code, 400)

    def test_missing_item_is_400(self):
        self.assertEqual(self.client.get('/api/prices/').status_code, 400)

    def test_unknown_or_inactive_item_is_404(self):
        self.assertEqual(self.client.get('/api/prices/', {'item': 'NOPE'}).status_code, 404)
        self.shingrix.is_active = False
        self.shingrix.save()
        self.assertEqual(self.get().status_code, 404)

    def test_query_count_does_not_grow_with_hospitals(self):
        for i in range(10):
            make_price(make_hospital(f'병원{i}'), self.shingrix, 200000 + i)
        # 백신 조회, 가격 목록, 마지막 수집 시각
        with self.assertNumQueries(3):
            self.get()


class HospitalDetailTests(ApiTestBase):
    def test_returns_hospital_and_prices(self):
        hospital = make_hospital('가병원', homepage='https://a.example.kr', lat=37.5, lng=127.0)
        make_price(hospital, self.shingrix, 200000, max_price=220000)
        make_price(hospital, self.skyzoster, 150000)

        response = self.client.get(f'/api/hospitals/{hospital.id}/')

        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body['name'], '가병원')
        self.assertEqual(body['homepage'], 'https://a.example.kr')
        # 빈 값은 null로 내보낸다.
        self.assertIsNone(body['phone'])
        self.assertIsNone(body['address'])
        self.assertEqual((body['lat'], body['lng']), (37.5, 127.0))
        self.assertEqual([p['item']['code'] for p in body['prices']], ['3Z5200301', '3Z5200303'])
        shingrix = body['prices'][1]
        self.assertEqual((shingrix['total_min_price'], shingrix['total_max_price']), (400000, 440000))
        self.assertEqual(shingrix['fetched_at'], '2026-11-16T15:00:00+09:00')
        self.assertIn('max-age=3600', response['Cache-Control'])

    def test_inactive_item_prices_are_hidden(self):
        hospital = make_hospital('가병원')
        make_price(hospital, self.shingrix, 200000)
        self.shingrix.is_active = False
        self.shingrix.save()
        self.assertEqual(self.client.get(f'/api/hospitals/{hospital.id}/').json()['prices'], [])

    def test_unknown_hospital_is_404(self):
        self.assertEqual(self.client.get('/api/hospitals/999999/').status_code, 404)

    def test_query_count(self):
        hospital = make_hospital('가병원')
        make_price(hospital, self.shingrix, 200000)
        make_price(hospital, self.skyzoster, 150000)
        # 병원, 가격(백신 포함)
        with self.assertNumQueries(2):
            self.client.get(f'/api/hospitals/{hospital.id}/')


class EventCreateTests(ApiTestBase):
    def setUp(self):
        super().setUp()
        # 호출 제한 횟수는 캐시에 쌓이므로 테스트끼리 영향을 주지 않게 비운다.
        cache.clear()
        self.addCleanup(cache.clear)
        self.hospital = make_hospital('가병원')

    def post(self, ip='203.0.113.1', forwarded=None, keep_nulls=False, **data):
        payload = {'visitor_id': str(uuid.uuid4()), 'kind': 'view_results', 'item': '3Z5200303'}
        payload.update(data)
        if not keep_nulls:
            # None은 "그 값을 보내지 않음"을 뜻한다. null을 직접 보내는 경우는 keep_nulls로 시험한다.
            payload = {k: v for k, v in payload.items() if v is not None}
        headers = {'REMOTE_ADDR': ip}
        if forwarded:
            headers['HTTP_X_FORWARDED_FOR'] = forwarded
        return self.client.post('/api/events/', payload, format='json', **headers)

    def test_saves_event_and_returns_204(self):
        visitor = uuid.uuid4()
        response = self.post(
            visitor_id=str(visitor), kind='click_call', hospital=self.hospital.id,
            sggu=GANGNAM, source='momcafe', experiment_group='summary_on',
        )

        self.assertEqual(response.status_code, 204)
        self.assertEqual(response.content, b'')
        event = Event.objects.get()
        self.assertEqual((event.visitor_id, event.kind), (visitor, 'click_call'))
        self.assertEqual((event.item, event.hospital, event.sggu_cd), (self.shingrix, self.hospital, GANGNAM))
        self.assertEqual((event.source, event.experiment_group), ('momcafe', 'summary_on'))

    def test_home_view_needs_only_visitor_and_kind(self):
        # 홈에서는 아직 백신도 구도 고르지 않았으므로 방문 ID와 종류만 온다.
        response = self.post(kind='view_home', item=None, source='naver')

        self.assertEqual(response.status_code, 204)
        event = Event.objects.get()
        self.assertEqual((event.kind, event.source), ('view_home', 'naver'))
        self.assertEqual((event.item, event.hospital, event.sggu_cd), (None, None, ''))

    def test_guide_view_needs_only_visitor_and_kind(self):
        # 백신 알아보기는 세 백신을 한 페이지에서 다루므로 백신을 정하지 않는다.
        response = self.post(kind='view_guide', item=None)

        self.assertEqual(response.status_code, 204)
        event = Event.objects.get()
        self.assertEqual((event.kind, event.item, event.hospital), ('view_guide', None, None))

    def test_null_optional_fields_are_saved_as_blank(self):
        response = self.post(
            kind='click_map', hospital=self.hospital.id, item=None,
            sggu=None, source=None, experiment_group=None, keep_nulls=True,
        )

        self.assertEqual(response.status_code, 204)
        event = Event.objects.get()
        self.assertEqual((event.sggu_cd, event.source, event.experiment_group), ('', '', ''))
        self.assertIsNone(event.item)

    def test_blank_optional_fields_are_saved_as_blank(self):
        self.assertEqual(self.post(sggu='', source='', experiment_group='').status_code, 204)
        self.assertEqual(Event.objects.get().source, '')

    def test_optional_fields_can_be_omitted(self):
        self.assertEqual(self.post().status_code, 204)
        event = Event.objects.get()
        self.assertEqual((event.sggu_cd, event.source, event.hospital), ('', '', None))

    def test_invalid_input_is_400(self):
        cases = {
            'visitor_id 없음': {'visitor_id': None},
            'visitor_id 형식': {'visitor_id': 'abc'},
            '종류 없음': {'kind': None},
            '모르는 종류': {'kind': 'purchase'},
            '없는 백신': {'item': 'NOPE'},
            '없는 병원': {'kind': 'click_map', 'hospital': 999999},
            '구 형식': {'sggu': '강남구'},
            '구 아랍 숫자': {'sggu': '١١٠٠٠١'},
            '구 전각 숫자': {'sggu': '１１０００１'},
            '유입 경로 대문자': {'source': 'MomCafe'},
            '유입 경로 길이': {'source': 'a' * 31},
            '유입 경로 특수문자': {'source': 'cafe<script>'},
            '실험 그룹 길이': {'experiment_group': 'a' * 21},
            '클릭에 병원 없음': {'kind': 'click_homepage'},
            '결과 조회에 백신 없음': {'kind': 'view_results', 'item': None},
        }
        for label, data in cases.items():
            with self.subTest(label):
                self.assertEqual(self.post(**data).status_code, 400)
        self.assertEqual(Event.objects.count(), 0)

    def test_inactive_item_event_is_still_recorded(self):
        # 조회 API에서는 숨기는 비활성 백신도 기록은 받는다 (serializers.EventSerializer 주석 참고).
        self.shingrix.is_active = False
        self.shingrix.save()

        self.assertEqual(self.post(item='3Z5200303').status_code, 204)
        self.assertEqual(Event.objects.get().item, self.shingrix)

    def test_get_is_not_allowed(self):
        self.assertEqual(self.client.get('/api/events/').status_code, 405)

    def test_rate_limited_after_60_per_minute(self):
        for _ in range(60):
            self.assertEqual(self.post().status_code, 204)
        self.assertEqual(self.post().status_code, 429)
        # 다른 곳에서 온 요청은 따로 센다.
        self.assertEqual(self.post(ip='203.0.113.2').status_code, 204)

    def test_forged_forwarded_header_does_not_bypass_limit(self):
        # 기본 설정(NUM_PROXIES=0)에서는 X-Forwarded-For를 무시한다.
        # 헤더를 매번 바꿔 보내도 실제 접속 주소가 같으면 같은 사람으로 센다.
        for i in range(60):
            self.post(forwarded=f'198.51.100.{i}')
        self.assertEqual(self.post(forwarded='198.51.100.250').status_code, 429)

    @override_settings(REST_FRAMEWORK={**settings.REST_FRAMEWORK, 'NUM_PROXIES': 1})
    def test_behind_one_proxy_counts_each_client_separately(self):
        proxy = '10.0.0.5'
        for _ in range(60):
            self.post(ip=proxy, forwarded='198.51.100.1')
        blocked = self.post(ip=proxy, forwarded='198.51.100.1')
        other_client = self.post(ip=proxy, forwarded='198.51.100.2')
        self.assertEqual((blocked.status_code, other_client.status_code), (429, 204))


@override_settings(CORS_ALLOWED_ORIGINS=['https://minidak.example'])
class CorsTests(ApiTestBase):
    def preflight(self, origin):
        return self.client.options(
            '/api/events/',
            HTTP_ORIGIN=origin,
            HTTP_ACCESS_CONTROL_REQUEST_METHOD='POST',
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS='content-type',
        )

    def test_allowed_origin_can_post_events(self):
        response = self.preflight('https://minidak.example')
        self.assertEqual(response['Access-Control-Allow-Origin'], 'https://minidak.example')

    def test_other_origin_is_not_allowed(self):
        self.assertNotIn('Access-Control-Allow-Origin', self.preflight('https://evil.example'))
