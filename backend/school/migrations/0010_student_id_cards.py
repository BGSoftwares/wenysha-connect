import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

import school.models


class Migration(migrations.Migration):

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('school', '0009_project_projectitem'),
    ]

    operations = [
        migrations.CreateModel(
            name='StudentIdCard',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('photo', models.FileField(blank=True, upload_to=school.models.student_id_photo_path)),
                ('photo_updated_at', models.DateTimeField(blank=True, null=True)),
                ('status', models.CharField(choices=[('pending', 'Waiting to be issued'), ('issued', 'Issued'), ('revoked', 'Withdrawn')], default='pending', max_length=10)),
                ('issued_at', models.DateTimeField(blank=True, null=True)),
                ('reissue_count', models.PositiveIntegerField(default=0)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('issued_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to=settings.AUTH_USER_MODEL)),
                ('photo_updated_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to=settings.AUTH_USER_MODEL)),
                ('student', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='id_card', to='school.student')),
            ],
        ),
        migrations.CreateModel(
            name='StudentIdCardLog',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('student_number', models.CharField(max_length=32)),
                ('student_name', models.CharField(max_length=255)),
                ('class_name', models.CharField(blank=True, max_length=64)),
                ('actor_name', models.CharField(blank=True, max_length=255)),
                ('action', models.CharField(choices=[('photo_added', 'Photo added'), ('photo_changed', 'Photo changed'), ('photo_removed', 'Photo removed'), ('issued', 'Issued'), ('reissued', 'Reissued'), ('revoked', 'Withdrawn')], max_length=16)),
                ('detail', models.CharField(blank=True, max_length=500)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('actor', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='+', to=settings.AUTH_USER_MODEL)),
                ('card', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='logs', to='school.studentidcard')),
                ('student', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='id_card_logs', to='school.student')),
            ],
            options={'ordering': ['-created_at', '-id']},
        ),
        migrations.AddIndex(
            model_name='studentidcardlog',
            index=models.Index(fields=['student', 'created_at'], name='idcardlog_student_created'),
        ),
        migrations.AddIndex(
            model_name='studentidcardlog',
            index=models.Index(fields=['action', 'created_at'], name='idcardlog_action_created'),
        ),
    ]
