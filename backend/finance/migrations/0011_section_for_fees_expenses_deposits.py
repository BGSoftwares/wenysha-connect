from django.db import migrations, models


def _field():
    return models.CharField(db_index=True, default='secondary', max_length=16)


class Migration(migrations.Migration):
    dependencies = [('finance', '0010_financesequence_expense_is_void_expense_void_reason_and_more')]
    operations = [
        migrations.AddField(model_name='feestructure', name='section', field=_field()),
        migrations.AddField(model_name='expense', name='section', field=_field()),
        migrations.AddField(model_name='bankdeposit', name='section', field=_field()),
    ]
