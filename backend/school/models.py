from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, models, transaction
from django.db.models import Sum
from django.conf import settings


class SchoolClass(models.Model):
    """e.g. Form 4A, Form 3B (Secondary) or Grade 5, ECD A (Primary)."""
    SECTION_CHOICES = [('secondary', 'Secondary School'), ('primary', 'Primary School')]
    name = models.CharField(max_length=64, unique=True)
    section = models.CharField(max_length=16, choices=SECTION_CHOICES, default='secondary', db_index=True)
    capacity = models.PositiveIntegerField(default=45)
    enrolled = models.PositiveIntegerField(default=0)  # denormalized count
    class_teacher = models.ForeignKey(
        'Teacher', on_delete=models.SET_NULL, null=True, blank=True, related_name='teaching_classes'
    )
    parents_whatsapp_group = models.CharField(
        max_length=512,
        blank=True,
        help_text='WhatsApp group invite link for class parents (chat.whatsapp.com/...)',
    )

    class Meta:
        verbose_name = 'Class'
        verbose_name_plural = 'Classes'


    def __str__(self):
        return self.name


class Teacher(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True, related_name='teacher_profile'
    )
    employee_id = models.CharField(
        max_length=32,
        blank=True,
        unique=True,
        help_text="Automatically assigned staff ID (e.g. AbleGodStaff001)",
    )
    name = models.CharField(max_length=255)
    department = models.CharField(max_length=128, blank=True)
    phone = models.CharField(max_length=32, blank=True)

    def save(self, *args, **kwargs):
        if not self.employee_id or not self.employee_id.strip():
            for attempt in range(10):
                candidate = generate_next_employee_id()
                try:
                    with transaction.atomic():
                        self.employee_id = candidate
                        update_fields = kwargs.get('update_fields')
                        if update_fields is not None:
                            kwargs['update_fields'] = set(update_fields) | {'employee_id'}
                        return super().save(*args, **kwargs)
                except IntegrityError:
                    if not type(self).objects.filter(employee_id=candidate).exists() or attempt == 9:
                        raise
                    self.employee_id = ''
            return
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.employee_id})" if self.employee_id else self.name


def generate_next_employee_id():
    import re
    prefix = 'AbleGodStaff'
    existing_ids = Teacher.objects.values_list('employee_id', flat=True)
    max_num = 0
    pattern = re.compile(rf'^{re.escape(prefix)}(\d+)$', re.IGNORECASE)
    for eid in existing_ids:
        match = pattern.fullmatch(eid or '')
        if match:
            max_num = max(max_num, int(match.group(1)))
    return f"{prefix}{max_num + 1:03d}"


class Subject(models.Model):
    name = models.CharField(max_length=128)
    code = models.CharField(max_length=32, blank=True)
    curriculum = models.CharField(max_length=64, blank=True)
    department = models.CharField(max_length=128, blank=True)


    def __str__(self):
        return self.name


STUDENT_ID_PREFIX = 'AbleGodStudent'


class StudentNumberSequence(models.Model):
    """One row that hands out student numbers in order.

    The counter only ever goes up, so a number is never given to a second child, even after the
    first one has been deleted. Receipts, bank references and report cards stay tied to one student.
    """
    last_number = models.PositiveIntegerField(default=0)

    def __str__(self):
        return f"Last student number issued: {self.last_number}"


@transaction.atomic
def allocate_student_id():
    """Issue the next free student number (AbleGodStudent00001, 00002, ...). Safe under concurrent signups."""
    user_model = get_user_model()
    sequence, _ = StudentNumberSequence.objects.select_for_update().get_or_create(pk=1)
    while True:
        sequence.last_number += 1
        candidate = f"{STUDENT_ID_PREFIX}{sequence.last_number:05d}"
        # Skip numbers already taken by hand-typed IDs or by a login that uses the number as its username.
        if (
            not Student.objects.filter(student_id__iexact=candidate).exists()
            and not user_model.objects.filter(username__iexact=candidate).exists()
        ):
            sequence.save(update_fields=['last_number'])
            return candidate


def generate_next_student_id():
    return allocate_student_id()


class Student(models.Model):
    STATUS_CHOICES = [('Active', 'Active'), ('Inactive', 'Inactive')]
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True, related_name='student_profile'
    )
    student_id = models.CharField(
        max_length=32, unique=True, blank=True,
        help_text='Issued automatically when the student is created. It is unique and never changes.',
    )
    name = models.CharField(max_length=255)
    school_class = models.ForeignKey(SchoolClass, on_delete=models.PROTECT, related_name='students')
    gender = models.CharField(max_length=16, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='Active')
    date_of_birth = models.DateField(null=True, blank=True)
    address = models.TextField(blank=True)

    class Meta:
        ordering = ['student_id']

    @transaction.atomic
    def save(self, *args, **kwargs):
        self.student_id = (self.student_id or '').strip()
        if self.pk:
            current = (type(self).objects.filter(pk=self.pk).values_list('student_id', flat=True).first() or '').strip()
            if current:
                if not self.student_id:
                    self.student_id = current
                elif self.student_id != current:
                    raise ValidationError({'student_id': 'A student number never changes once it has been issued.'})
        issued = False
        if not self.student_id:
            self.student_id = allocate_student_id()
            issued = True
        elif type(self).objects.filter(student_id__iexact=self.student_id).exclude(pk=self.pk).exists():
            raise ValidationError({'student_id': 'This student number is already in use.'})
        update_fields = kwargs.get('update_fields')
        if issued and update_fields is not None:
            kwargs['update_fields'] = set(update_fields) | {'student_id'}
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.student_id})"


class TeacherSubjectClass(models.Model):
    """Allocation: teacher teaches subject to class with N periods per week."""
    teacher = models.ForeignKey(Teacher, on_delete=models.CASCADE, related_name='allocations')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='allocations')
    school_class = models.ForeignKey(SchoolClass, on_delete=models.CASCADE, related_name='allocations')
    periods = models.PositiveIntegerField(default=0)
    room = models.CharField(max_length=32, blank=True)

    class Meta:
        unique_together = [['teacher', 'subject', 'school_class']]
        verbose_name_plural = 'Teacher subject class allocations'


    def __str__(self):
        return f"{self.teacher.name} - {self.subject.name} - {self.school_class.name}"


# --- Academic & Grading ---

class AcademicYear(models.Model):
    name = models.CharField(max_length=64, unique=True, help_text="e.g. 2024")
    start_date = models.DateField()
    end_date = models.DateField()
    is_current = models.BooleanField(default=False)


    def __str__(self):
        return self.name

class Term(models.Model):
    name = models.CharField(max_length=64, help_text="e.g. Term 1")
    academic_year = models.ForeignKey(AcademicYear, on_delete=models.CASCADE, related_name='terms')
    start_date = models.DateField()
    end_date = models.DateField()
    is_active = models.BooleanField(default=False)

    class Meta:
        unique_together = [['name', 'academic_year']]


    def __str__(self):
        return f"{self.name} - {self.academic_year.name}"

class Assessment(models.Model):
    ASSESSMENT_TYPES = [('Exam', 'Exam'), ('Assignment', 'Assignment'), ('Quiz', 'Quiz')]
    
    name = models.CharField(max_length=128)
    assessment_type = models.CharField(max_length=32, choices=ASSESSMENT_TYPES, default='Exam')
    # Link to TeacherSubjectClass to ensure valid assignment? Or just Subject+Class
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE)
    school_class = models.ForeignKey(SchoolClass, on_delete=models.CASCADE)
    term = models.ForeignKey(Term, on_delete=models.CASCADE)
    total_marks = models.DecimalField(max_digits=5, decimal_places=2, default=100.00)
    due_date = models.DateField(null=True, blank=True)


    def __str__(self):
        return f"{self.name} ({self.school_class} - {self.subject})"

class Grade(models.Model):
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='grades')
    assessment = models.ForeignKey(Assessment, on_delete=models.CASCADE, related_name='grades')
    score = models.DecimalField(max_digits=5, decimal_places=2)
    remarks = models.CharField(max_length=255, blank=True)
    date_recorded = models.DateField(auto_now_add=True)

    class Meta:
        unique_together = [['student', 'assessment']]


    def __str__(self):
        return f"{self.student.name} - {self.assessment.name}: {self.score}"


# --- Fees & Finance ---

class FeeStructure(models.Model):
    """Fees applicable to a class or school-wide for a term."""
    name = models.CharField(max_length=128, help_text="e.g. Tuition Term 1")
    term = models.ForeignKey(Term, on_delete=models.CASCADE)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    # Optional: simplify by just linking to class name string or M2M if fees vary by class significantly
    # For now, let's assume fees are generally per term, maybe varying by form level?
    # Simple valid approach: create multiple entries "Form 4 Tuition"
    description = models.TextField(blank=True)
    due_date = models.DateField(null=True, blank=True)


    def __str__(self):
        return f"{self.name} ({self.term})"

class StudentFee(models.Model):
    """Instance of a fee assigned to a specific student."""
    STATUS_CHOICES = [('Pending', 'Pending'), ('Partial', 'Partial'), ('Paid', 'Paid')]

    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='fees')
    fee_structure = models.ForeignKey(FeeStructure, on_delete=models.CASCADE)
    amount_due = models.DecimalField(max_digits=10, decimal_places=2) # Could differ from structure if scholarship
    amount_paid = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='Pending')

    def save(self, *args, **kwargs):
        if self.amount_paid >= self.amount_due:
            self.status = 'Paid'
        elif self.amount_paid > 0:
            self.status = 'Partial'
        else:
            self.status = 'Pending'
        super().save(*args, **kwargs)


    def __str__(self):
        return f"{self.student.name} - {self.fee_structure.name}"

class Payment(models.Model):
    student_fee = models.ForeignKey(StudentFee, on_delete=models.CASCADE, related_name='payments')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    date = models.DateField(auto_now_add=True)
    reference = models.CharField(max_length=64, blank=True)
    method = models.CharField(max_length=32, default='Cash') # Cash, Transfer, Ecocash

    class Meta:
        constraints = [
            models.CheckConstraint(check=models.Q(amount__gt=0), name='school_payment_amount_positive'),
        ]

    @staticmethod
    def _sync_fee_paid(fee_id):
        fee = StudentFee.objects.select_for_update().get(pk=fee_id)
        total_paid = Payment.objects.filter(student_fee_id=fee_id).aggregate(total=Sum('amount'))['total']
        fee.amount_paid = total_paid or Decimal('0')
        fee.save(update_fields=['amount_paid', 'status'])

    def save(self, *args, **kwargs):
        with transaction.atomic():
            previous_fee_id = None
            if self.pk:
                previous_fee_id = (
                    type(self).objects.select_for_update()
                    .filter(pk=self.pk)
                    .values_list('student_fee_id', flat=True)
                    .first()
                )
            fee_ids = sorted({fee_id for fee_id in (previous_fee_id, self.student_fee_id) if fee_id})
            list(StudentFee.objects.select_for_update().filter(pk__in=fee_ids).order_by('pk'))
            super().save(*args, **kwargs)
            for fee_id in fee_ids:
                self._sync_fee_paid(fee_id)

    def delete(self, *args, **kwargs):
        fee_id = self.student_fee_id
        with transaction.atomic():
            StudentFee.objects.select_for_update().get(pk=fee_id)
            result = super().delete(*args, **kwargs)
            self._sync_fee_paid(fee_id)
            return result

# --- Operations ---

class Attendance(models.Model):
    STATUS_CHOICES = [('Present', 'Present'), ('Absent', 'Absent'), ('Late', 'Late'), ('Excused', 'Excused')]
    
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='school_attendance_records')
    date = models.DateField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='Present')
    remarks = models.CharField(max_length=255, blank=True)

    class Meta:
        unique_together = [['student', 'date']]

class Timetable(models.Model):
    DAYS = [('Monday', 'Monday'), ('Tuesday', 'Tuesday'), ('Wednesday', 'Wednesday'), ('Thursday', 'Thursday'), ('Friday', 'Friday')]
    
    school_class = models.ForeignKey(SchoolClass, on_delete=models.CASCADE, related_name='timetable_entries')
    day_of_week = models.CharField(max_length=16, choices=DAYS)
    period_start = models.TimeField()
    period_end = models.TimeField()
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE)
    room = models.CharField(max_length=32, blank=True)
    teacher = models.ForeignKey(Teacher, on_delete=models.SET_NULL, null=True, blank=True)
    allocation = models.ForeignKey(
        TeacherSubjectClass, on_delete=models.CASCADE, null=True, blank=True,
        related_name='scheduled_periods'
    )

    class Meta:
        ordering = ['day_of_week', 'period_start']


class Project(models.Model):
    STATUS_CHOICES = [('planned', 'Planned'), ('active', 'Active'), ('on_hold', 'On hold'), ('completed', 'Completed')]
    CURRENCY_CHOICES = [('USD', 'US dollars'), ('ZWG', 'Zimbabwe Gold')]

    name = models.CharField(max_length=160)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default='planned')
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    lead = models.ForeignKey(Teacher, on_delete=models.SET_NULL, null=True, blank=True, related_name='led_projects')
    budget = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, choices=CURRENCY_CHOICES, default='USD')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.name


class ProjectItem(models.Model):
    """One activity (something to do) or resource (something needed) inside a project."""
    KIND_CHOICES = [('activity', 'Activity'), ('resource', 'Resource')]

    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='items')
    kind = models.CharField(max_length=10, choices=KIND_CHOICES, default='activity')
    title = models.CharField(max_length=200)
    notes = models.CharField(max_length=500, blank=True)
    due_date = models.DateField(null=True, blank=True)
    cost = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    done = models.BooleanField(default=False)

    class Meta:
        ordering = ['done', 'due_date', 'id']

    def __str__(self):
        return f'{self.project_id}: {self.title}'


def student_id_photo_path(instance, filename):
    """Random file name: a learner's photo address cannot be guessed from their name or number."""
    import uuid
    from pathlib import Path
    return f'student_id_photos/{uuid.uuid4().hex}{Path(filename).suffix.lower()}'


class StudentIdCard(models.Model):
    """One ID card record per learner: the photo printed on it and whether it has been issued."""
    STATUS_CHOICES = [('pending', 'Waiting to be issued'), ('issued', 'Issued'), ('revoked', 'Withdrawn')]

    student = models.OneToOneField(Student, on_delete=models.CASCADE, related_name='id_card')
    photo = models.FileField(upload_to=student_id_photo_path, blank=True)
    photo_updated_at = models.DateTimeField(null=True, blank=True)
    photo_updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='+'
    )
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='pending')
    issued_at = models.DateTimeField(null=True, blank=True)
    issued_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='+'
    )
    reissue_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f'ID card for {self.student}'


class StudentIdCardLog(models.Model):
    """Every change to an ID card, kept for administrators. Names and numbers are copied so the trail survives deletions."""
    ACTION_CHOICES = [
        ('photo_added', 'Photo added'),
        ('photo_changed', 'Photo changed'),
        ('photo_removed', 'Photo removed'),
        ('issued', 'Issued'),
        ('reissued', 'Reissued'),
        ('revoked', 'Withdrawn'),
    ]

    card = models.ForeignKey(StudentIdCard, on_delete=models.SET_NULL, null=True, blank=True, related_name='logs')
    student = models.ForeignKey(Student, on_delete=models.SET_NULL, null=True, blank=True, related_name='id_card_logs')
    student_number = models.CharField(max_length=32)
    student_name = models.CharField(max_length=255)
    class_name = models.CharField(max_length=64, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    actor_name = models.CharField(max_length=255, blank=True)
    action = models.CharField(max_length=16, choices=ACTION_CHOICES)
    detail = models.CharField(max_length=500, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['student', 'created_at'], name='idcardlog_student_created'),
            models.Index(fields=['action', 'created_at'], name='idcardlog_action_created'),
        ]

    def __str__(self):
        return f'{self.student_number} {self.action}'


from django.db.models.signals import post_delete  # noqa: E402
from django.dispatch import receiver  # noqa: E402


@receiver(post_delete, sender=StudentIdCard)
def delete_id_photo_file(sender, instance, **kwargs):
    """Removing a learner also removes their photo file from disk."""
    if instance.photo:
        instance.photo.delete(save=False)
