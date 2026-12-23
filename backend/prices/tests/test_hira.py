from datetime import date
from unittest import mock

import requests
from django.test import SimpleTestCase

from prices import hira


def item_xml(ykiho='Y1', name='가나병원', min_prc=200000, max_prc=200000, url='https://example-hospital.kr'):
    return (
        f'<item><adtFrDd>20260903</adtFrDd><clCd>21</clCd><clCdNm>병원</clCdNm>'
        f'<maxPrc>{max_prc}</maxPrc><minPrc>{min_prc}</minPrc>'
        f'<sgguCd>110001</sgguCd><sgguCdNm>강남구</sgguCdNm>'
        f'<sidoCd>110000</sidoCd><sidoCdNm>서울</sidoCdNm>'
        f'<urlAddr>{url}</urlAddr><yadmNm>{name}</yadmNm><ykiho>{ykiho}</ykiho></item>'
    )


def page_xml(items, total):
    return (
        '<?xml version="1.0" encoding="UTF-8"?><response>'
        '<header><resultCode>00</resultCode><resultMsg>NORMAL SERVICE.</resultMsg></header>'
        f'<body><items>{"".join(items)}</items><totalCount>{total}</totalCount></body></response>'
    )


def response(text, status=200):
    return mock.Mock(status_code=status, text=text)


class CleanHomepageTests(SimpleTestCase):
    def test_keeps_normal_address(self):
        self.assertEqual(hira.clean_homepage(' https://www.example.kr/a '), 'https://www.example.kr/a')

    def test_adds_scheme_when_missing(self):
        self.assertEqual(hira.clean_homepage('www.example.kr'), 'http://www.example.kr')

    def test_empty_values_become_blank(self):
        self.assertEqual(hira.clean_homepage(''), '')
        self.assertEqual(hira.clean_homepage(None), '')

    def test_hira_addresses_become_blank(self):
        self.assertEqual(hira.clean_homepage('https://www.hira.or.kr'), '')
        self.assertEqual(hira.clean_homepage('https://biz.hira.or.kr/index.do'), '')

    def test_similar_looking_host_is_kept(self):
        self.assertEqual(hira.clean_homepage('https://nothira.or.kr'), 'https://nothira.or.kr')

    def test_unusable_values_become_blank(self):
        self.assertEqual(hira.clean_homepage('없음'), '')
        self.assertEqual(hira.clean_homepage('javascript:alert(1)'), '')

    def test_address_longer_than_column_becomes_blank(self):
        fits = 'https://example.kr/' + 'a' * (hira.MAX_HOMEPAGE_LENGTH - len('https://example.kr/'))
        self.assertEqual(hira.clean_homepage(fits), fits)
        self.assertEqual(hira.clean_homepage(fits + 'a'), '')


class ParsePageTests(SimpleTestCase):
    def test_parses_rows_and_total(self):
        rows, total = hira.parse_page(page_xml([item_xml(min_prc=160000, max_prc=180000)], total=7))
        self.assertEqual(total, 7)
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual((row.ykiho, row.name, row.cl_cd, row.sggu_cd), ('Y1', '가나병원', '21', '110001'))
        self.assertEqual((row.min_price, row.max_price), (160000, 180000))
        self.assertEqual(row.effective_from, date(2026, 9, 3))
        self.assertEqual(row.homepage, 'https://example-hospital.kr')

    def test_empty_result(self):
        xml = (
            '<response><header><resultCode>00</resultCode></header>'
            '<body><items/><totalCount>0</totalCount></body></response>'
        )
        self.assertEqual(hira.parse_page(xml), ([], 0))

    def test_error_result_code_raises(self):
        xml = '<response><header><resultCode>99</resultCode><resultMsg>ERR</resultMsg></header></response>'
        with self.assertRaisesMessage(hira.HiraError, 'resultCode=99'):
            hira.parse_page(xml)

    def test_gateway_error_raises(self):
        xml = (
            '<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg>'
            '<returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg>'
            '</cmmMsgHeader></OpenAPI_ServiceResponse>'
        )
        with self.assertRaisesMessage(hira.HiraError, 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR'):
            hira.parse_page(xml)

    def test_non_xml_raises(self):
        with self.assertRaises(hira.HiraError):
            hira.parse_page('<html>점검 중')

    def test_unreadable_price_raises(self):
        with self.assertRaises(hira.HiraError):
            hira.parse_page(page_xml([item_xml(min_prc='문의')], total=1))

    def test_unreadable_date_raises(self):
        xml = page_xml([item_xml()], total=1).replace('20260903', '2026-09')
        with self.assertRaises(hira.HiraError):
            hira.parse_page(xml)


class FetchItemPricesTests(SimpleTestCase):
    def setUp(self):
        patcher = mock.patch('prices.hira.time.sleep')
        self.sleep = patcher.start()
        self.addCleanup(patcher.stop)

    def test_reads_every_page(self):
        session = mock.Mock()
        with mock.patch.object(hira, 'PAGE_SIZE', 2):
            session.get.side_effect = [
                response(page_xml([item_xml('A'), item_xml('B')], total=3)),
                response(page_xml([item_xml('C')], total=3)),
            ]
            rows = hira.fetch_item_prices('key', '3Z5200303', '110000', session=session)

        self.assertEqual([r.ykiho for r in rows], ['A', 'B', 'C'])
        pages = [call.kwargs['params']['pageNo'] for call in session.get.call_args_list]
        self.assertEqual(pages, [1, 2])
        params = session.get.call_args_list[0].kwargs['params']
        self.assertEqual((params['itemCd'], params['sidoCd']), ('3Z5200303', '110000'))

    def test_incomplete_result_raises(self):
        session = mock.Mock()
        session.get.side_effect = [
            response(page_xml([item_xml('A')], total=3)),
            response(page_xml([], total=3)),
        ]
        with (
            mock.patch.object(hira, 'PAGE_SIZE', 1),
            self.assertRaisesMessage(hira.HiraError, '3건 중 1건'),
        ):
            hira.fetch_item_prices('key', 'X', '110000', session=session)

    def test_retries_server_error_then_succeeds(self):
        session = mock.Mock()
        session.get.side_effect = [response('', status=502), response(page_xml([item_xml('A')], total=1))]
        rows = hira.fetch_item_prices('key', 'X', '110000', session=session)
        self.assertEqual(len(rows), 1)
        self.assertEqual(session.get.call_count, 2)

    def test_does_not_retry_auth_error(self):
        session = mock.Mock()
        session.get.return_value = response('', status=403)
        with self.assertRaisesMessage(hira.HiraError, 'HTTP 403'):
            hira.fetch_item_prices('key', 'X', '110000', session=session)
        self.assertEqual(session.get.call_count, 1)

    def test_network_error_message_hides_service_key(self):
        session = mock.Mock()
        session.get.side_effect = requests.ConnectionError('https://apis.data.go.kr/?ServiceKey=SECRET-KEY')
        with self.assertRaises(hira.HiraError) as caught:
            hira.fetch_item_prices('SECRET-KEY', 'X', '110000', session=session)
        self.assertNotIn('SECRET-KEY', str(caught.exception))
        self.assertEqual(session.get.call_count, hira.MAX_ATTEMPTS)

    def test_missing_key_raises_without_calling(self):
        session = mock.Mock()
        with self.assertRaises(hira.HiraError):
            hira.fetch_item_prices('', 'X', '110000', session=session)
        session.get.assert_not_called()


def info_xml(ykiho='Y1', name='가나병원', telno='02-1234-5678', addr='서울특별시 강남구 테헤란로 1', x='127.03', y='37.5'):
    return (
        f'<item><addr>{addr}</addr><clCd>21</clCd><clCdNm>병원</clCdNm>'
        f'<sgguCd>110001</sgguCd><sgguCdNm>강남구</sgguCdNm><sidoCd>110000</sidoCd>'
        f'<telno>{telno}</telno><XPos>{x}</XPos><YPos>{y}</YPos>'
        f'<yadmNm>{name}</yadmNm><ykiho>{ykiho}</ykiho></item>'
    )


class CleanPhoneTests(SimpleTestCase):
    def test_keeps_digits_and_hyphens(self):
        self.assertEqual(hira.clean_phone(' 02-1234-5678 '), '02-1234-5678')
        self.assertEqual(hira.clean_phone('1588-1234'), '1588-1234')

    def test_too_short_or_empty_becomes_blank(self):
        self.assertEqual(hira.clean_phone(''), '')
        self.assertEqual(hira.clean_phone(None), '')
        self.assertEqual(hira.clean_phone('02-123'), '')
        self.assertEqual(hira.clean_phone('없음'), '')

    def test_longer_than_column_becomes_blank(self):
        self.assertEqual(hira.clean_phone('02-1234-5678-9999-0000'), '')

    def test_adds_area_code_to_local_number(self):
        # 실제 응답에 "2222-4888"처럼 지역번호 없이 오는 병원이 있다.
        self.assertEqual(hira.clean_phone('2222-4888', '02'), '02-2222-4888')
        self.assertEqual(hira.clean_phone('555-1234', '02'), '02-555-1234')

    def test_area_code_is_not_added_to_full_or_nationwide_numbers(self):
        self.assertEqual(hira.clean_phone('02-6485-1234', '02'), '02-6485-1234')
        self.assertEqual(hira.clean_phone('031-123-4567', '02'), '031-123-4567')
        self.assertEqual(hira.clean_phone('010-1234-5678', '02'), '010-1234-5678')
        self.assertEqual(hira.clean_phone('1588-1234', '02'), '1588-1234')

    def test_drops_area_code_before_nationwide_number(self):
        # 실제 응답에 "02-1661-9991"처럼 대표번호 앞에 지역번호를 붙인 병원이 있다(서울 42곳).
        self.assertEqual(hira.clean_phone('02-1661-9991', '02'), '1661-9991')
        self.assertEqual(hira.clean_phone('02-1588-1511'), '1588-1511')
        self.assertEqual(hira.clean_phone('031-1899-2228', '02'), '1899-2228')
        self.assertEqual(hira.clean_phone('0215771234'), '1577-1234')

    def test_seoul_number_that_starts_with_1_is_not_nationwide(self):
        # 02 뒤가 1로 시작해도 8자리가 아니면 대표번호가 아니다.
        self.assertEqual(hira.clean_phone('02-155-1234'), '02-155-1234')

    def test_without_area_code_short_local_number_becomes_blank(self):
        self.assertEqual(hira.clean_phone('555-1234'), '')


class ParseHospitalInfoPageTests(SimpleTestCase):
    def test_parses_contact_and_coordinates(self):
        rows, total = hira.parse_hospital_info_page(page_xml([info_xml()], total=1))
        self.assertEqual(total, 1)
        self.assertEqual(
            rows[0],
            hira.HospitalInfoRow(
                ykiho='Y1',
                name='가나병원',
                sggu_cd='110001',
                address='서울특별시 강남구 테헤란로 1',
                phone='02-1234-5678',
                lat=37.5,
                lng=127.03,
            ),
        )

    def test_bad_coordinates_become_none(self):
        rows, _ = hira.parse_hospital_info_page(
            page_xml([info_xml(x='', y='abc'), info_xml(ykiho='Y2', x='37.5', y='127.03')], total=2)
        )
        self.assertEqual([(r.lat, r.lng) for r in rows], [(None, None), (None, None)])

    def test_omitted_empty_fields_become_blank(self):
        # 실제 응답은 값이 빈 항목을 태그째 뺀다. 한 페이지 전체에 전화번호가 없어도 실패로 보지 않는다.
        item = info_xml().replace('<telno>02-1234-5678</telno>', '').replace('<addr>서울특별시 강남구 테헤란로 1</addr>', '')
        rows, _ = hira.parse_hospital_info_page(page_xml([item], total=1))
        self.assertEqual((rows[0].phone, rows[0].address), ('', ''))

    def test_seoul_local_number_gets_02(self):
        rows, _ = hira.parse_hospital_info_page(page_xml([info_xml(telno='2222-4888')], total=1))
        self.assertEqual(rows[0].phone, '02-2222-4888')

    def test_blank_phone_in_some_rows_is_fine(self):
        rows, _ = hira.parse_hospital_info_page(page_xml([info_xml(), info_xml(ykiho='Y2', telno='')], total=2))
        self.assertEqual([r.phone for r in rows], ['02-1234-5678', ''])

    def test_gateway_error_raises(self):
        body = (
            '<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</errMsg>'
            '</cmmMsgHeader></OpenAPI_ServiceResponse>'
        )
        with self.assertRaisesMessage(hira.HiraError, 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR'):
            hira.parse_hospital_info_page(body)


def busy_xml():
    return (
        '<response><header><resultCode>99</resultCode>'
        '<resultMsg>No resources currently available in pool dsOpenapi</resultMsg></header></response>'
    )


class FetchHospitalInfoTests(SimpleTestCase):
    def setUp(self):
        patcher = mock.patch('prices.hira.time.sleep')
        self.sleep = patcher.start()
        self.addCleanup(patcher.stop)

    def test_retries_busy_server(self):
        session = mock.Mock()
        session.get.side_effect = [response(busy_xml()), response(page_xml([info_xml('A')], total=1))]
        with self.assertLogs('prices.hira', 'WARNING') as logs:
            rows = hira.fetch_hospital_info('key', '110000', '21', session=session)
        self.assertEqual([r.ykiho for r in rows], ['A'])
        self.assertEqual(session.get.call_count, 2)
        self.assertIn('5초 뒤에 다시 받음', logs.output[0])

    def test_gives_up_when_busy_keeps_coming(self):
        session = mock.Mock()
        session.get.return_value = response(busy_xml())
        with (
            self.assertLogs('prices.hira', 'WARNING'),
            self.assertRaisesMessage(hira.HiraError, 'resultCode=99'),
        ):
            hira.fetch_hospital_info('key', '110000', '21', session=session)
        self.assertEqual(session.get.call_count, len(hira.BUSY_RETRY_DELAYS) + 1)
        # 몇 분 동안 바쁜 경우까지 기다린다.
        self.assertGreaterEqual(sum(call.args[0] for call in self.sleep.call_args_list), 180)

    def test_other_error_codes_are_not_retried(self):
        session = mock.Mock()
        session.get.return_value = response(
            '<response><header><resultCode>30</resultCode><resultMsg>X</resultMsg></header></response>'
        )
        with self.assertRaises(hira.HiraError):
            hira.fetch_hospital_info('key', '110000', '21', session=session)
        self.assertEqual(session.get.call_count, 1)

    def test_reads_every_page_for_one_type(self):
        session = mock.Mock()
        with mock.patch.object(hira, 'PAGE_SIZE', 1):
            session.get.side_effect = [
                response(page_xml([info_xml('A')], total=2)),
                response(page_xml([info_xml('B')], total=2)),
            ]
            rows = hira.fetch_hospital_info('key', '110000', '21', session=session)

        self.assertEqual([r.ykiho for r in rows], ['A', 'B'])
        first = session.get.call_args_list[0]
        self.assertTrue(first.args[0].startswith(hira.HOSP_INFO_URL))
        params = first.kwargs['params']
        self.assertEqual((params['sidoCd'], params['clCd']), ('110000', '21'))

    def test_incomplete_result_raises(self):
        session = mock.Mock()
        session.get.side_effect = [
            response(page_xml([info_xml('A')], total=2)),
            response(page_xml([], total=2)),
        ]
        with mock.patch.object(hira, 'PAGE_SIZE', 1), self.assertRaisesMessage(hira.HiraError, '2건 중 1건'):
            hira.fetch_hospital_info('key', '110000', '21', session=session)

    def test_missing_key_raises_without_calling(self):
        session = mock.Mock()
        with self.assertRaises(hira.HiraError):
            hira.fetch_hospital_info('', '110000', '21', session=session)
        session.get.assert_not_called()
