from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('content', '0006_gallery_carousel_management')]
    operations = [
        migrations.AddField(
            model_name='learningmaterial', name='section',
            field=models.CharField(db_index=True, default='secondary', max_length=16),
        ),
    ]
