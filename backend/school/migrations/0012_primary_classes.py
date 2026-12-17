from django.db import migrations

PRIMARY_CLASSES = ['ECD A', 'ECD B'] + [f'Grade {n}' for n in range(1, 8)]


def add_primary_classes(apps, schema_editor):
    SchoolClass = apps.get_model('school', 'SchoolClass')
    for name in PRIMARY_CLASSES:
        # A class that already exists under this name is left exactly as it is.
        SchoolClass.objects.get_or_create(name=name, defaults={'section': 'primary', 'capacity': 40})


class Migration(migrations.Migration):
    dependencies = [('school', '0011_schoolclass_section')]
    operations = [migrations.RunPython(add_primary_classes, migrations.RunPython.noop)]
