from django.db import migrations

# 대상포진 백신. 상위 분류 코드(1991C010)로는 조회되지 않아 세부 코드를 쓴다.
ZOSTER_ITEMS = [
    ('3Z5200301', '스카이조스터주', 1),
    ('3Z5200302', '조스타박스주', 1),
    ('3Z5200303', '싱그릭스주', 2),
]


def seed(apps, schema_editor):
    Item = apps.get_model('prices', 'Item')
    for code, name, doses in ZOSTER_ITEMS:
        Item.objects.update_or_create(
            code=code, defaults={'name': name, 'category': '대상포진', 'doses': doses}
        )


def unseed(apps, schema_editor):
    Item = apps.get_model('prices', 'Item')
    Item.objects.filter(code__in=[code for code, _, _ in ZOSTER_ITEMS]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ('prices', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(seed, unseed),
    ]
