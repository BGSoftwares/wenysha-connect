from django.core.validators import MinValueValidator
from django.db import models
from django.conf import settings
from school.models import SchoolClass, Subject, Student


class Exam(models.Model):
    REPORT_TYPE_CHOICES = [
        ('fortnightly_tests', 'Fortnightly Tests'),
        ('monthly_report_card', 'Monthly Report Card'),
        ('end_of_1st_term', 'End of 1st Term'),
        ('end_of_2nd_term', 'End of 2nd Term'),
        ('end_of_3rd_term', 'End of 3rd Term'),
    ]
    STATUS_CHOICES = [
        ('scheduled', 'Scheduled'),
        ('ongoing', 'Ongoing'),
        ('completed', 'Completed'),
        ('grading', 'Grading in Progress'),
    ]
    section = models.CharField(max_length=16, default='secondary', db_index=True)  # which school sits this exam
    name = models.CharField(max_length=255)
    report_type = models.CharField(max_length=32, choices=REPORT_TYPE_CHOICES, default='fortnightly_tests')
    results_published = models.BooleanField(default=False)
    results_published_at = models.DateTimeField(null=True, blank=True)
    term = models.CharField(max_length=32)
    year = models.CharField(max_length=8)
    start_date = models.DateField()
    end_date = models.DateField()
    status = models.CharField(max_length=32, choices=STATUS_CHOICES, default='scheduled')
    created_at = models.DateTimeField(auto_now_add=True)
    classes = models.ManyToManyField(SchoolClass, related_name='exams', blank=True)
    subjects = models.ManyToManyField(Subject, related_name='exams', blank=True)

    class Meta:
        ordering = ['-start_date']

    # End-of-term exams always carry the standard title; other exams keep the name they were given
    # (the portal suggests "End of Month" and "Fortnightly Test").
    CANONICAL_NAMES = {
        'end_of_1st_term': 'End of Term 1',
        'end_of_2nd_term': 'End of Term 2',
        'end_of_3rd_term': 'End of Term 3',
    }

    def save(self, *args, **kwargs):
        canonical = self.CANONICAL_NAMES.get(self.report_type)
        if canonical:
            self.name = canonical
            update_fields = kwargs.get('update_fields')
            if update_fields is not None:
                kwargs['update_fields'] = set(update_fields) | {'name'}
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class ExamSchedule(models.Model):
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='schedules')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='exam_schedules')
    school_class = models.ForeignKey(SchoolClass, on_delete=models.CASCADE, related_name='exam_schedules')
    date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    venue = models.CharField(max_length=64, blank=True)
    invigilator = models.CharField(max_length=128, blank=True)

    class Meta:
        ordering = ['date', 'start_time']

    def __str__(self):
        return f"{self.exam.name} - {self.subject.name} - {self.school_class.name}"


class ReportCardReview(models.Model):
    """Class-teacher and principal comments for one learner's exam report."""
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='report_card_reviews')
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='report_card_reviews')
    class_teacher_comment = models.TextField(blank=True)
    principal_comment = models.TextField(blank=True)
    class_teacher_submitted_at = models.DateTimeField(null=True, blank=True)
    class_teacher_submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='submitted_report_card_reviews',
    )
    principal_reviewed_at = models.DateTimeField(null=True, blank=True)
    # Entered by the class teacher: the day the next term opens, printed on the report card.
    next_term_begins = models.DateField(null=True, blank=True)
    principal_reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='principal_reviewed_report_cards',
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['exam', 'student'], name='unique_exam_student_report_review'),
        ]
        ordering = ['student__name']

    def __str__(self):
        return f"{self.exam.name} - {self.student.name} review"


class ExamMark(models.Model):
    """Marks per student per subject per exam."""
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='marks')
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='exam_marks')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='exam_marks')
    total_marks = models.PositiveIntegerField(default=100)
    # Marks may be fractional (67.5). An absent learner has absent=True and scored=0; the mark is kept so
    # the sheet is complete, but it is left out of averages, grades and rankings.
    scored = models.DecimalField(max_digits=6, decimal_places=2, default=0, validators=[MinValueValidator(0)])
    absent = models.BooleanField(default=False)
    comment = models.CharField(max_length=500, blank=True, default='')

    class Meta:
        unique_together = [['exam', 'student', 'subject']]
        ordering = ['student', 'subject']

    def __str__(self):
        if self.absent:
            return f"{self.student.name} - {self.subject.name} - absent"
        return f"{self.student.name} - {self.subject.name} - {self.scored}/{self.total_marks}"


class MarkSubmission(models.Model):
    """A teacher's submitted mark sheet for one class, subject and exam."""
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='submissions')
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name='mark_submissions')
    school_class = models.ForeignKey(SchoolClass, on_delete=models.CASCADE, related_name='mark_submissions')
    teacher_name = models.CharField(max_length=255, blank=True)
    note = models.TextField(blank=True)
    submitted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-submitted_at']


from . import ranking_cache  # noqa: E402,F401  (registers the cache-invalidation signals)


class PublishedRanking(models.Model):
    """A learner's class and year-group positions exactly as they stood when the exam's results were published.

    Parents and students see these fixed positions, so a mark corrected after publishing changes the marks, never
    the positions already shown on report cards.
    """
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name='published_rankings')
    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name='published_rankings')
    class_position = models.PositiveIntegerField(null=True, blank=True)
    class_total = models.PositiveIntegerField(default=0)
    level_position = models.PositiveIntegerField(null=True, blank=True)
    level_total = models.PositiveIntegerField(null=True, blank=True)
    level_name = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['exam', 'student'], name='exams_one_published_ranking_per_student')]

    def __str__(self):
        return f'{self.exam_id}/{self.student_id}: {self.class_position}'
