from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('school', '0010_student_id_cards'),
    ]

    operations = [
        migrations.AddField(
            model_name='schoolclass',
            name='section',
            field=models.CharField(
                choices=[('secondary', 'Secondary School'), ('primary', 'Primary School')],
                db_index=True, default='secondary', max_length=16,
            ),
        ),
    ]
