from django.db import models


class Hospital(models.Model):
    """병원 기본 정보. 심평원의 암호화된 요양기호(ykiho)로 구분한다."""

    ykiho = models.CharField('요양기호', max_length=200, unique=True)
    name = models.CharField('병원명', max_length=100)
    cl_cd = models.CharField('종별코드', max_length=4)
    cl_name = models.CharField('종별', max_length=20)
    sido_cd = models.CharField('시도코드', max_length=6, db_index=True)
    sido_name = models.CharField('시도', max_length=20)
    sggu_cd = models.CharField('시군구코드', max_length=6, db_index=True)
    sggu_name = models.CharField('시군구', max_length=30)
    # 병원 홈페이지. 쓸 수 없는 값(빈 값, 심평원 주소)은 수집 시점에 빈 문자열로 정리한다.
    homepage = models.URLField('홈페이지', max_length=500, blank=True)
    # 아래 값은 비급여 API에 없어서 병원정보서비스로 따로 채운다.
    address = models.CharField('주소', max_length=200, blank=True)
    phone = models.CharField('전화번호', max_length=20, blank=True)
    lat = models.FloatField('위도', null=True, blank=True)
    lng = models.FloatField('경도', null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = verbose_name_plural = '병원'

    def __str__(self):
        return self.name

    @property
    def has_homepage(self):
        return bool(self.homepage)

    @property
    def has_phone(self):
        return bool(self.phone)

    @property
    def has_location(self):
        return self.lat is not None and self.lng is not None


class Item(models.Model):
    """가격을 비교할 비급여 항목(백신)."""

    code = models.CharField('항목코드', max_length=20, unique=True)
    name = models.CharField('백신명', max_length=50)
    category = models.CharField('분류', max_length=50)
    doses = models.PositiveSmallIntegerField('접종 횟수', default=1)
    is_active = models.BooleanField('수집 대상', default=True)

    class Meta:
        verbose_name = verbose_name_plural = '항목'

    def __str__(self):
        return self.name

    def total_price(self, per_dose):
        """1회 가격으로 예상 총 비용을 구한다. 총 비용 계산은 이 메서드 한 곳에서만 한다."""
        return per_dose * self.doses


class Price(models.Model):
    """병원이 심평원에 보고한 현재 가격. 병원과 항목 조합마다 한 행."""

    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name='prices')
    item = models.ForeignKey(Item, on_delete=models.CASCADE, related_name='prices')
    min_price = models.PositiveIntegerField('최소가')
    max_price = models.PositiveIntegerField('최대가')
    effective_from = models.DateField('적용 시작일')
    fetched_at = models.DateTimeField('수집 시각')

    class Meta:
        verbose_name = verbose_name_plural = '가격'
        constraints = [
            models.UniqueConstraint(fields=['hospital', 'item'], name='uniq_price_hospital_item'),
        ]
        indexes = [models.Index(fields=['item', 'min_price'])]

    def __str__(self):
        return f'{self.hospital} / {self.item}: {self.min_price}'


class PriceHistory(models.Model):
    """가격이 바뀌거나 목록에서 사라질 때 남기는 이전 값."""

    class Reason(models.TextChoices):
        CHANGED = 'changed', '가격 변경'
        REMOVED = 'removed', '목록에서 사라짐'

    hospital = models.ForeignKey(Hospital, on_delete=models.CASCADE, related_name='price_history')
    item = models.ForeignKey(Item, on_delete=models.CASCADE, related_name='price_history')
    min_price = models.PositiveIntegerField('최소가')
    max_price = models.PositiveIntegerField('최대가')
    effective_from = models.DateField('적용 시작일')
    # 병원이 목록에서 빠진 것을 가격 변동으로 오해하지 않도록 기록 시점에 사유를 남긴다.
    # 나중에 현재 가격 유무로 추정하면 재등록이나 변경 후 삭제를 구분할 수 없다.
    reason = models.CharField('사유', max_length=10, choices=Reason.choices)
    recorded_at = models.DateTimeField('기록 시각', auto_now_add=True)

    class Meta:
        verbose_name = verbose_name_plural = '가격 이력'
        indexes = [models.Index(fields=['hospital', 'item', 'recorded_at'])]

    def __str__(self):
        return f'{self.hospital} / {self.item}: {self.min_price} ({self.recorded_at:%Y-%m-%d})'


class Event(models.Model):
    """이용 기록. 개인을 식별할 값은 저장하지 않는다."""

    class Kind(models.TextChoices):
        VIEW_HOME = 'view_home', '홈 화면 조회'
        VIEW_RESULTS = 'view_results', '결과 화면 조회'
        VIEW_HOSPITAL = 'view_hospital', '병원 상세 조회'
        VIEW_GUIDE = 'view_guide', '백신 알아보기 조회'
        CLICK_MAP = 'click_map', '지도 보기 클릭'
        CLICK_CALL = 'click_call', '전화 걸기 클릭'
        CLICK_HOMEPAGE = 'click_homepage', '홈페이지 클릭'

    # 브라우저에 저장하는 무작위 값. 같은 방문자의 조회와 클릭을 묶는 데만 쓴다.
    # 기본값을 두지 않는다. 빠졌을 때 새 값이 자동으로 생기면 방문자 단위 집계가 조용히 틀어진다.
    visitor_id = models.UUIDField('익명 방문 ID', db_index=True)
    kind = models.CharField('종류', max_length=20, choices=Kind.choices)
    item = models.ForeignKey(Item, null=True, blank=True, on_delete=models.SET_NULL)
    sggu_cd = models.CharField('시군구코드', max_length=6, blank=True)
    hospital = models.ForeignKey(Hospital, null=True, blank=True, on_delete=models.SET_NULL)
    source = models.CharField('유입 경로', max_length=30, blank=True)
    experiment_group = models.CharField('실험 그룹', max_length=20, blank=True)
    created_at = models.DateTimeField('시각', auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = verbose_name_plural = '이용 기록'
        indexes = [models.Index(fields=['kind', 'created_at'])]

    def __str__(self):
        return f'{self.get_kind_display()} ({self.created_at:%Y-%m-%d %H:%M})'
