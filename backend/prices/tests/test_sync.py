from datetime import UTC, date, datetime
from io import StringIO
from unittest import mock

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from prices.hira import HiraError, PriceRow
from prices.models import Hospital, Item, Price, PriceHistory
from prices.sync import apply_item_prices, merge_duplicate_rows

SEOUL = '110000'
NOW = datetime(2026, 11, 16, 9, 0, tzinfo=UTC)
LATER = datetime(2026, 11, 17, 9, 0, tzinfo=UTC)


def row(ykiho='Y1', price=200000, max_price=None, effective=date(2026, 9, 3), sido_cd=SEOUL, **extra):
    values = {
        'ykiho': ykiho,
        'name': f'{ykiho}병원',
        'cl_cd': '21',
        'cl_name': '병원',
        'sido_cd': sido_cd,
        'sido_name': '서울',
        'sggu_cd': '110001',
        'sggu_name': '강남구',
        'homepage': '',
        'min_price': price,
        'max_price': max_price or price,
        'effective_from': effective,
    }
    values.update(extra)
    return PriceRow(**values)


class ApplyItemPricesTests(TestCase):
    def setUp(self):
        # 초기 항목은 마이그레이션이 넣어 둔다.
        self.item = Item.objects.get(code='3Z5200303')

    def test_creates_hospitals_and_prices(self):
        stats = apply_item_prices(self.item, [row('A', 160000), row('B', 250000)], SEOUL, NOW)

        self.assertEqual((stats.created, stats.changed, stats.unchanged, stats.removed), (2, 0, 0, 0))
        price = Price.objects.get(hospital__ykiho='A')
        self.assertEqual((price.min_price, price.max_price), (160000, 160000))
        self.assertEqual(price.effective_from, date(2026, 9, 3))
        self.assertEqual(price.fetched_at, NOW)
        self.assertEqual(PriceHistory.objects.count(), 0)

    def test_same_data_again_changes_nothing_but_fetch_time(self):
        apply_item_prices(self.item, [row('A', 160000)], SEOUL, NOW)
        stats = apply_item_prices(self.item, [row('A', 160000)], SEOUL, LATER)

        self.assertEqual((stats.created, stats.changed, stats.unchanged), (0, 0, 1))
        self.assertEqual(Price.objects.count(), 1)
        self.assertEqual(Price.objects.get().fetched_at, LATER)
        self.assertEqual(PriceHistory.objects.count(), 0)

    def test_price_change_keeps_old_value_in_history(self):
        apply_item_prices(self.item, [row('A', 160000)], SEOUL, NOW)
        stats = apply_item_prices(
            self.item, [row('A', 180000, effective=date(2026, 11, 10))], SEOUL, LATER
        )

        self.assertEqual(stats.changed, 1)
        price = Price.objects.get()
        self.assertEqual((price.min_price, price.effective_from), (180000, date(2026, 11, 10)))
        history = PriceHistory.objects.get()
        self.assertEqual((history.min_price, history.effective_from), (160000, date(2026, 9, 3)))
        self.assertEqual(history.hospital.ykiho, 'A')
        self.assertEqual(history.reason, PriceHistory.Reason.CHANGED)

    def test_hospital_missing_from_list_is_removed_with_history(self):
        apply_item_prices(self.item, [row('A', 160000), row('B', 250000)], SEOUL, NOW)
        stats = apply_item_prices(self.item, [row('A', 160000)], SEOUL, LATER)

        self.assertEqual(stats.removed, 1)
        self.assertEqual(list(Price.objects.values_list('hospital__ykiho', flat=True)), ['A'])
        history = PriceHistory.objects.get()
        self.assertEqual((history.min_price, history.reason), (250000, PriceHistory.Reason.REMOVED))
        # 병원 자체는 다른 항목 가격이 있을 수 있으므로 남겨 둔다.
        self.assertTrue(Hospital.objects.filter(ykiho='B').exists())

    def test_other_items_and_regions_are_untouched(self):
        other_item = Item.objects.get(code='3Z5200301')
        apply_item_prices(other_item, [row('A', 150000)], SEOUL, NOW)
        apply_item_prices(self.item, [row('P', 240000, sido_cd='210000')], '210000', NOW)

        stats = apply_item_prices(self.item, [row('B', 250000)], SEOUL, LATER)

        self.assertEqual(stats.removed, 0)
        self.assertTrue(Price.objects.filter(item=other_item, hospital__ykiho='A').exists())
        self.assertTrue(Price.objects.filter(item=self.item, hospital__ykiho='P').exists())

    def test_hospital_details_are_refreshed(self):
        apply_item_prices(self.item, [row('A', 160000)], SEOUL, NOW)
        apply_item_prices(
            self.item, [row('A', 160000, name='새이름병원', homepage='https://new.example.kr')], SEOUL, LATER
        )

        hospital = Hospital.objects.get()
        self.assertEqual((hospital.name, hospital.homepage), ('새이름병원', 'https://new.example.kr'))

    def test_change_then_removal_keeps_both_reasons(self):
        apply_item_prices(self.item, [row('A', 160000)], SEOUL, NOW)
        apply_item_prices(self.item, [row('A', 180000)], SEOUL, LATER)
        apply_item_prices(self.item, [], SEOUL, LATER)
        # 다시 보고되어도 앞선 삭제 기록은 삭제로 남아야 한다.
        apply_item_prices(self.item, [row('A', 190000)], SEOUL, LATER)

        reasons = list(PriceHistory.objects.order_by('id').values_list('min_price', 'reason'))
        self.assertEqual(
            reasons, [(160000, PriceHistory.Reason.CHANGED), (180000, PriceHistory.Reason.REMOVED)]
        )
        self.assertEqual(Price.objects.get().min_price, 190000)

    def test_duplicate_rows_for_same_hospital_are_merged(self):
        rows = [
            row('A', 200000),
            row('B', 250000),
            row('A', 180000, max_price=230000, effective=date(2026, 11, 1), name='새이름병원'),
        ]
        stats = apply_item_prices(self.item, rows, SEOUL, NOW)

        self.assertEqual((stats.created, stats.merged), (2, 1))
        price = Price.objects.get(hospital__ykiho='A')
        self.assertEqual((price.min_price, price.max_price), (180000, 230000))
        self.assertEqual(price.effective_from, date(2026, 11, 1))
        self.assertEqual(Hospital.objects.get(ykiho='A').name, '새이름병원')


class MergeDuplicateRowsTests(TestCase):
    def test_rows_without_duplicates_are_unchanged(self):
        rows = [row('A', 1), row('B', 2)]
        self.assertEqual(merge_duplicate_rows(rows), rows)

    def test_keeps_widest_price_range_and_first_seen_order(self):
        merged = merge_duplicate_rows([
            row('A', 200000, max_price=210000),
            row('B', 100000),
            row('A', 190000, max_price=250000),
        ])

        self.assertEqual([r.ykiho for r in merged], ['A', 'B'])
        self.assertEqual((merged[0].min_price, merged[0].max_price), (190000, 250000))

    def test_details_follow_most_recent_row_even_if_it_came_first(self):
        merged = merge_duplicate_rows([
            row('A', 200000, effective=date(2026, 11, 1), name='최근병원'),
            row('A', 150000, effective=date(2026, 9, 3), name='예전병원'),
        ])

        self.assertEqual(len(merged), 1)
        self.assertEqual((merged[0].name, merged[0].effective_from), ('최근병원', date(2026, 11, 1)))
        self.assertEqual(merged[0].min_price, 150000)


class SyncPricesCommandTests(TestCase):
    def run_command(self, *args):
        out, err = StringIO(), StringIO()
        call_command('sync_prices', *args, stdout=out, stderr=err)
        return out.getvalue(), err.getvalue()

    def test_syncs_every_active_item(self):
        Item.objects.filter(code='3Z5200302').update(is_active=False)
        with mock.patch(
            'prices.management.commands.sync_prices.fetch_item_prices', return_value=[row('A', 160000)]
        ) as fetch:
            out, _ = self.run_command()

        self.assertEqual([call.args[1] for call in fetch.call_args_list], ['3Z5200301', '3Z5200303'])
        self.assertEqual(Price.objects.count(), 2)
        self.assertIn('신규 1', out)

    def test_failed_item_keeps_its_data_and_others_continue(self):
        target = Item.objects.get(code='3Z5200303')
        apply_item_prices(target, [row('A', 160000)], SEOUL, NOW)

        def fetch(key, code, sido):
            if code == '3Z5200303':
                raise HiraError('3건 중 1건만 받음')
            return [row('B', 150000)]

        with (
            mock.patch('prices.management.commands.sync_prices.fetch_item_prices', side_effect=fetch),
            self.assertRaisesMessage(CommandError, '3Z5200303'),
        ):
            self.run_command()

        self.assertEqual(Price.objects.get(item=target).min_price, 160000)
        self.assertEqual(PriceHistory.objects.count(), 0)
        self.assertEqual(Price.objects.exclude(item=target).count(), 2)

    def test_unexpected_error_does_not_stop_other_items(self):
        def fetch(key, code, sido):
            if code == '3Z5200301':
                raise RuntimeError('예상 밖의 문제')
            return [row('A', 160000)]

        with (
            mock.patch('prices.management.commands.sync_prices.fetch_item_prices', side_effect=fetch),
            self.assertRaisesMessage(CommandError, '3Z5200301'),
        ):
            out, err = StringIO(), StringIO()
            try:
                call_command('sync_prices', stdout=out, stderr=err)
            finally:
                self.assertIn('RuntimeError', err.getvalue())

        self.assertEqual(
            sorted(Price.objects.values_list('item__code', flat=True)), ['3Z5200302', '3Z5200303']
        )

    def test_duplicate_rows_are_reported(self):
        with mock.patch(
            'prices.management.commands.sync_prices.fetch_item_prices',
            return_value=[row('A', 160000), row('A', 150000)],
        ):
            out, _ = self.run_command('--item', '3Z5200303')

        self.assertIn('중복 합침 1', out)

    def test_unknown_item_code_fails(self):
        with self.assertRaises(CommandError):
            self.run_command('--item', 'NOPE')
