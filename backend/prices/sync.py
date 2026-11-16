"""받아온 가격을 DB에 반영한다."""

from dataclasses import dataclass, replace

from django.db import transaction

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
