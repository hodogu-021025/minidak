"""받아온 가격과 병원정보(주소, 전화번호, 좌표)를 DB에 반영한다."""

from collections import Counter
from dataclasses import dataclass, replace

from django.db import transaction
from django.utils import timezone

from .models import Hospital, Price, PriceHistory


@dataclass
class SyncStats:
    created: int = 0
    changed: int = 0
    unchanged: int = 0
    removed: int = 0
    merged: int = 0


def merge_duplicate_rows(rows):
    """같은 병원이 여러 행으로 오면 한 행으로 합친다.

    DB에는 병원과 항목 조합마다 한 행만 둘 수 있어서, 합치지 않으면 저장이 실패한다.
    최소가는 가장 낮은 값, 최대가는 가장 높은 값을 쓰고, 적용 시작일과 병원 정보는
    가장 최근에 적용된 행을 따른다. 병원이 처음 나온 순서는 유지한다.
    """
    merged = {}
    for row in rows:
        kept = merged.get(row.ykiho)
        if kept is None:
            merged[row.ykiho] = row
            continue
        latest = row if row.effective_from > kept.effective_from else kept
        merged[row.ykiho] = replace(
            latest,
            min_price=min(kept.min_price, row.min_price),
            max_price=max(kept.max_price, row.max_price),
        )
    return list(merged.values())


@transaction.atomic
def apply_item_prices(item, rows, sido_cd, fetched_at):
    """한 항목의 한 시도 가격 전체를 DB에 반영한다.

    rows는 그 항목과 시도의 "전체" 목록이어야 한다. 목록에 없는 기존 가격은
    병원이 더 이상 보고하지 않는 것으로 보고 이력에 남긴 뒤 지운다.
    """
    unique_rows = merge_duplicate_rows(rows)
    stats = SyncStats(merged=len(rows) - len(unique_rows))
    existing = {
        price.hospital.ykiho: price
        for price in Price.objects.select_related('hospital').filter(
            item=item, hospital__sido_cd=sido_cd
        )
    }

    for row in unique_rows:
        hospital, _ = Hospital.objects.update_or_create(
            ykiho=row.ykiho,
            defaults={
                'name': row.name,
                'cl_cd': row.cl_cd,
                'cl_name': row.cl_name,
                'sido_cd': row.sido_cd,
                'sido_name': row.sido_name,
                'sggu_cd': row.sggu_cd,
                'sggu_name': row.sggu_name,
                'homepage': row.homepage,
            },
        )
        price = existing.pop(row.ykiho, None)
        new_values = (row.min_price, row.max_price, row.effective_from)

        if price is None:
            Price.objects.create(
                hospital=hospital,
                item=item,
                min_price=row.min_price,
                max_price=row.max_price,
                effective_from=row.effective_from,
                fetched_at=fetched_at,
            )
            stats.created += 1
            continue

        if (price.min_price, price.max_price, price.effective_from) != new_values:
            _record_history(price, PriceHistory.Reason.CHANGED)
            price.min_price, price.max_price, price.effective_from = new_values
            stats.changed += 1
        else:
            stats.unchanged += 1
        price.fetched_at = fetched_at
        price.save()

    for price in existing.values():
        _record_history(price, PriceHistory.Reason.REMOVED)
        price.delete()
        stats.removed += 1

    return stats


def _record_history(price, reason):
    PriceHistory.objects.create(
        hospital=price.hospital,
        item=price.item,
        min_price=price.min_price,
        max_price=price.max_price,
        effective_from=price.effective_from,
        reason=reason,
    )


@dataclass
class HospitalInfoStats:
    by_ykiho: int = 0
    by_name: int = 0
    not_found: int = 0
    with_phone: int = 0
    changed: int = 0


@transaction.atomic
def apply_hospital_info(rows, sido_cd):
    """병원정보서비스에서 받은 주소, 전화번호, 좌표를 그 시도의 병원에 채운다.

    병원을 새로 만들지는 않는다. 가격이 있는 병원만 이 서비스에 나오면 된다.
    연결은 요양기호(ykiho)로 하고, 요양기호가 맞지 않으면 같은 구의 같은 이름으로 한다.
    요양기호는 암호화되어 와서 두 서비스의 값이 같은지 미리 알 수 없기 때문이다.
    이름으로 연결하는 것은 요양기호로 어느 병원에도 연결되지 않은 행뿐이고, 한 구에 이름이 같은 병원이
    둘 이상이면(받은 목록에서든 DB에서든) 이름으로는 연결하지 않는다. 한 행의 전화번호가 두 병원에
    들어가거나, 두 행 가운데 아무거나 고르게 되기 때문이다.
    목록에서 찾지 못한 병원은 원래 값을 그대로 둔다.
    """
    hospitals = list(Hospital.objects.filter(sido_cd=sido_cd))
    db_ykihos = {hospital.ykiho for hospital in hospitals}
    by_ykiho = {row.ykiho: row for row in rows if row.ykiho}
    unmatched_rows = [row for row in rows if row.ykiho not in db_ykihos]
    row_names = Counter((row.sggu_cd, row.name) for row in unmatched_rows)
    db_names = Counter((hospital.sggu_cd, hospital.name) for hospital in hospitals)
    by_name = {
        (row.sggu_cd, row.name): row
        for row in unmatched_rows
        if row_names[(row.sggu_cd, row.name)] == 1 and db_names[(row.sggu_cd, row.name)] == 1
    }

    stats = HospitalInfoStats()
    changed = []
    for hospital in hospitals:
        row = by_ykiho.get(hospital.ykiho)
        if row is not None:
            stats.by_ykiho += 1
        else:
            row = by_name.get((hospital.sggu_cd, hospital.name))
            if row is None:
                stats.not_found += 1
                continue
            stats.by_name += 1

        new_values = (row.address, row.phone, row.lat, row.lng)
        if row.phone:
            stats.with_phone += 1
        if (hospital.address, hospital.phone, hospital.lat, hospital.lng) != new_values:
            hospital.address, hospital.phone, hospital.lat, hospital.lng = new_values
            changed.append(hospital)

    # 바뀐 병원만 한 번에 저장한다. bulk_update는 auto_now를 채우지 않아서 수정 시각을 직접 넣는다.
    now = timezone.now()
    for hospital in changed:
        hospital.updated_at = now
    Hospital.objects.bulk_update(changed, ['address', 'phone', 'lat', 'lng', 'updated_at'])
    stats.changed = len(changed)
    return stats
