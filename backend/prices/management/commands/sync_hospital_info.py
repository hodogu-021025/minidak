from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from prices.hira import HiraError, fetch_hospital_info
from prices.models import Hospital
from prices.sync import apply_hospital_info

SEOUL = '110000'


class Command(BaseCommand):
    help = '심평원 병원정보서비스에서 주소, 전화번호, 좌표를 받아 DB의 병원에 채운다. sync_prices 다음에 돌린다.'

    def add_arguments(self, parser):
        parser.add_argument('--sido', default=SEOUL, help='시도코드 (기본: 서울 110000)')

    def handle(self, *args, **options):
        sido_cd = options['sido']
        # DB에 있는 병원의 종별만 받는다. 종별 없이 받으면 의원까지 수천 곳을 받게 된다.
        cl_codes = sorted(
            Hospital.objects.filter(sido_cd=sido_cd).values_list('cl_cd', flat=True).distinct()
        )
        if not cl_codes:
            raise CommandError('DB에 병원이 없음. sync_prices를 먼저 돌린다.')

        rows = []
        for cl_cd in cl_codes:
            try:
                received = fetch_hospital_info(settings.HIRA_HOSPINFO_SERVICE_KEY, sido_cd, cl_cd)
            except HiraError as exc:
                # 한 종별이라도 빠지면 그 종별 병원이 "목록에 없음"으로 세어지므로 전체를 멈춘다.
                # DB는 아직 바꾸지 않았다.
                raise CommandError(f'종별 {cl_cd} 받기 실패: {exc}') from None
            self.stdout.write(f'종별 {cl_cd}: {len(received)}곳 받음')
            rows.extend(received)

        # 받은 전체에 전화번호가 하나도 없으면 응답 항목 이름(telno)이 바뀐 것으로 본다.
        # 그대로 반영하면 모든 병원의 전화번호가 빈 값으로 덮어써진다.
        if rows and not any(row.phone for row in rows):
            raise CommandError('받은 병원 전체에 전화번호가 없음. 응답 형식(telno)을 확인. DB는 바꾸지 않았다.')

        stats = apply_hospital_info(rows, sido_cd)
        self.stdout.write(
            f'연결 {stats.by_ykiho + stats.by_name} (요양기호 {stats.by_ykiho}, 이름 {stats.by_name}) / '
            f'못 찾음 {stats.not_found} / 전화번호 있음 {stats.with_phone} / 바뀜 {stats.changed}'
        )
