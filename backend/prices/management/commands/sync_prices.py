import traceback

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from prices.hira import HiraError, fetch_item_prices
from prices.models import Item
from prices.sync import apply_item_prices

SEOUL = '110000'


class Command(BaseCommand):
    help = '심평원 API에서 수집 대상 항목의 병원별 가격을 받아 DB에 반영한다.'

    def add_arguments(self, parser):
        parser.add_argument('--item', help='이 항목코드만 수집한다 (기본: 수집 대상 전체)')
        parser.add_argument('--sido', default=SEOUL, help='시도코드 (기본: 서울 110000)')

    def handle(self, *args, **options):
        items = Item.objects.filter(is_active=True).order_by('code')
        if options['item']:
            items = items.filter(code=options['item'])
        if not items:
            raise CommandError('수집할 항목이 없음')

        failed = []
        for item in items:
            # 한 항목이 실패해도 나머지는 계속 수집한다. DB 반영은 항목 단위로 묶여 있어서
            # 실패한 항목의 DB는 수집 전 상태로 남는다.
            try:
                rows = fetch_item_prices(settings.HIRA_SERVICE_KEY, item.code, options['sido'])
                stats = apply_item_prices(item, rows, options['sido'], timezone.now())
            except HiraError as exc:
                failed.append(item.code)
                self.stderr.write(self.style.ERROR(f'{item.name}({item.code}) 실패: {exc}'))
                continue
            except Exception as exc:
                failed.append(item.code)
                self.stderr.write(
                    self.style.ERROR(
                        f'{item.name}({item.code}) 예상하지 못한 오류: {type(exc).__name__}: {exc}'
                    )
                )
                self.stderr.write(traceback.format_exc())
                continue

            line = (
                f'{item.name}({item.code}): 받음 {len(rows)} / 신규 {stats.created} / '
                f'변경 {stats.changed} / 동일 {stats.unchanged} / 삭제 {stats.removed}'
            )
            if stats.merged:
                line += f' / 중복 합침 {stats.merged}'
            self.stdout.write(line)

        if failed:
            raise CommandError(f'실패한 항목: {", ".join(failed)}')
