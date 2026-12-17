from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0006_usersignature'),
    ]

    operations = [
        migrations.AddField(
            model_name='userprofile',
            name='secondary_access',
            field=models.BooleanField(default=True),
        ),
        migrations.AddField(
            model_name='userprofile',
            name='primary_access',
            field=models.BooleanField(default=False),
        ),
    ]
