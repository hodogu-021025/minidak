"""API 응답과 입력의 형태."""

from rest_framework import serializers

from .models import Event, Hospital, Item, Price

# 유입 경로와 실험 그룹 값으로 받을 수 있는 문자: 영문 소문자, 숫자, 밑줄
TOKEN_PATTERN = r'^[a-z0-9_]{1,%d}$'
# \d는 아랍 숫자, 전각 숫자 같은 다른 문자 체계의 숫자도 받으므로 0~9로 직접 적는다.
SGGU_PATTERN = r'^[0-9]{6}$'


class BlankAsNullField(serializers.CharField):
    """빈 문자열을 null로 내보낸다. 프론트는 null인지만 보고 버튼을 숨긴다."""

    def to_representation(self, value):
        return value or None


class OptionalRegexField(serializers.RegexField):
    """선택 입력 문자열. 빠지거나 null이거나 빈 값이면 빈 문자열로 저장한다.

    프론트는 "값이 없음"을 null로 보내는 경우가 많다. 이용 기록은 보통 응답을 확인하지
    않으므로, null을 거절하면 기록이 조용히 사라진다.
    """

    def __init__(self, regex, **kwargs):
        super().__init__(regex, required=False, allow_blank=True, allow_null=True, **kwargs)

    def validate_empty_values(self, data):
        if data is None:
            return True, ''
        return super().validate_empty_values(data)


class ItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = Item
        fields = ['code', 'name', 'category', 'doses']


class PriceAmountSerializer(serializers.ModelSerializer):
    """가격 공통 항목. 목록과 병원 상세가 같은 모양을 쓴다."""

    total_min_price = serializers.SerializerMethodField()
    total_max_price = serializers.SerializerMethodField()

    class Meta:
        model = Price
        fields = ['min_price', 'max_price', 'total_min_price', 'total_max_price', 'effective_from']

    def get_total_min_price(self, price):
        return price.item.total_price(price.min_price)

    def get_total_max_price(self, price):
        return price.item.total_price(price.max_price)


class HospitalPriceRowSerializer(PriceAmountSerializer):
    """가격 목록의 한 줄: 병원 요약과 그 병원의 가격."""

    id = serializers.IntegerField(source='hospital.id')
    name = serializers.CharField(source='hospital.name')
    cl_cd = serializers.CharField(source='hospital.cl_cd')
    cl_name = serializers.CharField(source='hospital.cl_name')
    sggu_cd = serializers.CharField(source='hospital.sggu_cd')
    sggu_name = serializers.CharField(source='hospital.sggu_name')
    has_homepage = serializers.BooleanField(source='hospital.has_homepage')
    has_phone = serializers.BooleanField(source='hospital.has_phone')
    has_location = serializers.BooleanField(source='hospital.has_location')

    class Meta(PriceAmountSerializer.Meta):
        fields = [
            'id', 'name', 'cl_cd', 'cl_name', 'sggu_cd', 'sggu_name',
            *PriceAmountSerializer.Meta.fields,
            'has_homepage', 'has_phone', 'has_location',
        ]


class HospitalItemPriceSerializer(PriceAmountSerializer):
    """병원 상세의 백신별 가격."""

    item = ItemSerializer()

    class Meta(PriceAmountSerializer.Meta):
        fields = ['item', *PriceAmountSerializer.Meta.fields, 'fetched_at']


class HospitalDetailSerializer(serializers.ModelSerializer):
    homepage = BlankAsNullField()
    phone = BlankAsNullField()
    address = BlankAsNullField()
    prices = HospitalItemPriceSerializer(many=True)

    class Meta:
        model = Hospital
        fields = [
            'id', 'name', 'cl_cd', 'cl_name', 'sido_name', 'sggu_cd', 'sggu_name',
            'address', 'phone', 'homepage', 'lat', 'lng', 'prices',
        ]


class ItemQuerySerializer(serializers.Serializer):
    item = serializers.CharField(max_length=20)


class PriceQuerySerializer(ItemQuerySerializer):
    sggu = serializers.RegexField(SGGU_PATTERN, required=False)


class EventSerializer(serializers.ModelSerializer):
    """이용 기록 입력. 로그인 없이 누구나 부를 수 있으므로 값을 엄격하게 검증한다."""

    NEEDS_HOSPITAL = {
        Event.Kind.VIEW_HOSPITAL,
        Event.Kind.CLICK_MAP,
        Event.Kind.CLICK_CALL,
        Event.Kind.CLICK_HOMEPAGE,
    }

    # 조회 API와 달리 비활성 백신과 가격이 사라진 병원도 받는다. 캐시된 화면이나 이미 열어 둔
    # 탭에서 늦게 도착하는 기록을 잃지 않기 위해서다. 조회 조건과 맞추려고 바꾸지 않는다.
    item = serializers.SlugRelatedField(
        slug_field='code', queryset=Item.objects.all(), required=False, allow_null=True
    )
    hospital = serializers.PrimaryKeyRelatedField(
        queryset=Hospital.objects.all(), required=False, allow_null=True
    )
    sggu = OptionalRegexField(SGGU_PATTERN, source='sggu_cd')
    source = OptionalRegexField(TOKEN_PATTERN % 30)
    experiment_group = OptionalRegexField(TOKEN_PATTERN % 20)

    class Meta:
        model = Event
        fields = ['visitor_id', 'kind', 'item', 'sggu', 'hospital', 'source', 'experiment_group']

    def validate(self, attrs):
        kind = attrs['kind']
        if kind in self.NEEDS_HOSPITAL and not attrs.get('hospital'):
            raise serializers.ValidationError({'hospital': '이 종류의 기록에는 병원이 필요함'})
        if kind == Event.Kind.VIEW_RESULTS and not attrs.get('item'):
            raise serializers.ValidationError({'item': '결과 화면 조회 기록에는 백신이 필요함'})
        return attrs
