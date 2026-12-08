from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('finance', '0008_expense'),
    ]

    operations = [
        migrations.AddField(
            model_name='invoice',
            name='academic_year',
            field=models.CharField(blank=True, default='', max_length=16),
        ),
    ]
