from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('exams', '0010_rename_end_of_term_exams')]
    operations = [
        migrations.AddField(
            model_name='exam', name='section',
            field=models.CharField(db_index=True, default='secondary', max_length=16),
        ),
    ]
