from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('notices', '0002_notice_approved_at_notice_approved_by_and_more')]
    operations = [
        migrations.AddField(
            model_name='notice', name='section',
            field=models.CharField(db_index=True, default='secondary', max_length=16),
        ),
    ]
