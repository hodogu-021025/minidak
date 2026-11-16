import statistics

from django.db.models import Count, Max, Prefetch
from django.shortcuts import get_object_or_404
from django.utils.cache import patch_cache_control
from rest_framework import serializers, status
from rest_framework.generics import ListAPIView, RetrieveAPIView
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import Hospital, Item, Price
from .serializers import (
    EventSerializer,
    HospitalDetailSerializer,
    HospitalPriceRowSerializer,
    ItemQuerySerializer,
    ItemSerializer,
    PriceQuerySerializer,
)

# 가격은 하루 한 번만 바뀐다.
CACHE_SECONDS = 60 * 60


class PublicCacheMixin:
    """성공한 조회 응답에만 캐시를 허용한다. 오류 응답은 캐시하지 않는다."""

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        if request.method == 'GET' and response.status_code == status.HTTP_200_OK:
            patch_cache_control(response, public=True, max_age=CACHE_SECONDS)
        return response


def get_active_item(query_serializer_class, request):
    query = query_serializer_class(data=request.query_params)
    query.is_valid(raise_exception=True)
    item = get_object_or_404(Item, code=query.validated_data['item'], is_active=True)
    return item, query.validated_data


def summarize(item, prices):
    """구(또는 서울 전체) 가격 요약. 병원마다 최소가를 대표 가격으로 쓴다.

    중앙값은 median_low로 구한다. 병원 수가 짝수여도 실제로 있는 가격이 나와서
    "중앙값과 같은 가격의 병원이 없다"는 상황이 생기지 않는다.
    """
    values = sorted(price.min_price for price in prices)
    if not values:
        return {
            'count': 0,
            'min': None, 'median': None, 'max': None,
            'total_min': None, 'total_median': None, 'total_max': None,
        }
    low, mid, high = values[0], statistics.median_low(values), values[-1]
    return {
        'count': len(values),
        'min': low, 'median': mid, 'max': high,
        'total_min': item.total_price(low),
        'total_median': item.total_price(mid),
        'total_max': item.total_price(high),
    }


def latest_fetched_at(item):
    """그 백신의 마지막 수집 시각. 결과가 0건인 구에서도 기준 시각을 보여주기 위해 백신 전체로 구한다."""
    latest = Price.objects.filter(item=item).aggregate(latest=Max('fetched_at'))['latest']
    return serializers.DateTimeField().to_representation(latest) if latest else None


class ItemListView(PublicCacheMixin, ListAPIView):
    """백신 목록."""

    queryset = Item.objects.filter(is_active=True).order_by('category', 'code')
    serializer_class = ItemSerializer


class DistrictListView(PublicCacheMixin, APIView):
    """그 백신의 가격 정보가 있는 구 목록과 구별 병원 수."""

    def get(self, request):
        item, _ = get_active_item(ItemQuerySerializer, request)
        rows = (
            Price.objects.filter(item=item)
            .values('hospital__sggu_cd', 'hospital__sggu_name')
            .annotate(count=Count('id'))
            .order_by('hospital__sggu_cd')
        )
        return Response({
            'item': ItemSerializer(item).data,
            'districts': [
                {
                    'sggu_cd': row['hospital__sggu_cd'],
                    'sggu_name': row['hospital__sggu_name'],
                    'count': row['count'],
                }
                for row in rows
            ],
        })


class PriceListView(PublicCacheMixin, APIView):
    """결과 화면: 가격 요약과 병원 목록. sggu를 빼면 전체를 돌려준다.

    종별 필터는 프론트에서 목록만 거른다. 요약은 항상 구 전체 기준이다.
    """

    def get(self, request):
        item, params = get_active_item(PriceQuerySerializer, request)
        prices = (
            Price.objects.filter(item=item)
            .select_related('hospital', 'item')
            # 가격이 같으면 이름순으로 해서 순서가 매번 같게 한다.
            .order_by('min_price', 'hospital__name', 'id')
        )
        if 'sggu' in params:
            prices = prices.filter(hospital__sggu_cd=params['sggu'])
        prices = list(prices)

        return Response({
            'item': ItemSerializer(item).data,
            'summary': summarize(item, prices),
            'fetched_at': latest_fetched_at(item),
            'hospitals': HospitalPriceRowSerializer(prices, many=True).data,
        })


class HospitalDetailView(PublicCacheMixin, RetrieveAPIView):
    """병원 상세와 그 병원의 모든 백신 가격."""

    serializer_class = HospitalDetailSerializer
    queryset = Hospital.objects.prefetch_related(
        Prefetch(
            'prices',
            queryset=Price.objects.filter(item__is_active=True)
            .select_related('item')
            .order_by('item__code'),
        )
    )


class EventCreateView(APIView):
    """이용 기록 저장. 브라우저가 직접 부른다.

    호출 제한은 IP 기준으로 세지만 IP는 메모리에서만 쓰고 DB에는 남기지 않는다.
    """

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'events'

    def post(self, request):
        serializer = EventSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(status=status.HTTP_204_NO_CONTENT)
