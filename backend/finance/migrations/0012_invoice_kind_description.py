from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('finance', '0011_section_for_fees_expenses_deposits')]
    operations = [
        migrations.AddField(model_name='invoice', name='kind', field=models.CharField(choices=[('fees', 'School fees'), ('other', 'Other payment')], db_index=True, default='fees', max_length=8)),
        migrations.AddField(model_name='invoice', name='description', field=models.CharField(blank=True, default='', max_length=160)),
    ]
