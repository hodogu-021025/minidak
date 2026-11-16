from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('prices', '0003_event_visitor_id_required'),
    ]

    operations = [
        migrations.AddField(
            model_name='pricehistory',
            name='reason',
            # 이 컬럼을 넣기 전에는 이력이 한 건도 쌓이지 않았다. 기본값은 마이그레이션에만 쓴다.
            field=models.CharField(
                choices=[('changed', '가격 변경'), ('removed', '목록에서 사라짐')],
                default='changed',
                max_length=10,
                verbose_name='사유',
            ),
            preserve_default=False,
        ),
    ]
