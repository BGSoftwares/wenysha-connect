from rest_framework import serializers
from core.sections import active_section
from .models import Exam, ExamSchedule, ExamMark, MarkSubmission, ReportCardReview
from core.roles import is_admin, portal_role
from school.models import SchoolClass, Student, Subject, TeacherSubjectClass


class ExamSerializer(serializers.ModelSerializer):
    class Meta:
        model = Exam
        fields = [
            'id', 'name', 'report_type', 'results_published', 'results_published_at', 'term', 'year', 'start_date', 'end_date', 'status', 'created_at',
            'classes', 'subjects'
        ]
        read_only_fields = ['results_published_at']

    def validate_classes(self, classes):
        request = self.context.get('request')
        section = active_section(request) if request is not None else None
        wrong = [c.name for c in classes if section and c.section != section]
        if wrong:
            raise serializers.ValidationError(f"{', '.join(wrong)} belong to the other school. Switch school to use them.")
        return classes


class ExamScheduleSerializer(serializers.ModelSerializer):
    exam_name = serializers.CharField(source='exam.name', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    class_name = serializers.CharField(source='school_class.name', read_only=True)

    class Meta:
        model = ExamSchedule
        fields = [
            'id', 'exam', 'exam_name', 'subject', 'subject_name', 'school_class', 'class_name',
            'date', 'start_time', 'end_time', 'venue', 'invigilator'
        ]


class ExamMarkSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.name', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    # Sent to the browser as a number (67.5), not a string, so averages can be calculated directly.
    scored = serializers.DecimalField(max_digits=6, decimal_places=2, min_value=0, coerce_to_string=False, required=False)

    class Meta:
        model = ExamMark
        fields = ['id', 'exam', 'student', 'student_name', 'subject', 'subject_name', 'total_marks', 'scored', 'absent', 'comment']

    def validate(self, attrs):
        exam = attrs.get('exam', getattr(self.instance, 'exam', None))
        student = attrs.get('student', getattr(self.instance, 'student', None))
        subject = attrs.get('subject', getattr(self.instance, 'subject', None))
        total_marks = attrs.get('total_marks', getattr(self.instance, 'total_marks', None))
        if 'absent' in attrs or 'scored' in attrs:
            # Entering a score clears an earlier absence; marking absent forces the score to zero.
            absent = attrs.get('absent', False if 'scored' in attrs else bool(getattr(self.instance, 'absent', False)))
            attrs['absent'] = absent
            if absent:
                attrs['scored'] = 0
        scored = attrs.get('scored', getattr(self.instance, 'scored', None))
        if total_marks is not None and total_marks <= 0:
            raise serializers.ValidationError({'total_marks': 'Total marks must be greater than zero.'})
        if scored is not None and scored < 0:
            raise serializers.ValidationError({'scored': 'Score cannot be negative.'})
        if total_marks is not None and scored is not None and scored > total_marks:
            raise serializers.ValidationError({'scored': 'Score cannot exceed total marks.'})
        if exam and student and subject:
            if not exam.classes.filter(pk=student.school_class_id).exists():
                raise serializers.ValidationError({'student': 'This student is not in a class assigned to the exam.'})
            if not exam.subjects.filter(pk=subject.pk).exists():
                raise serializers.ValidationError({'subject': 'This subject is not assigned to the exam.'})

            request = self.context.get('request')
            if request and portal_role(request.user) == 'teacher':
                if exam.results_published:
                    raise serializers.ValidationError({'detail': 'Published marks can only be changed by an administrator.'})
                if not TeacherSubjectClass.objects.filter(
                    teacher__user=request.user,
                    school_class_id=student.school_class_id,
                    subject_id=subject.pk,
                ).exists():
                    raise serializers.ValidationError({'detail': 'You can only enter marks for your allocated class and subject.'})
            elif request and not is_admin(request.user):
                raise serializers.ValidationError({'detail': 'Your account cannot enter examination marks.'})
        return attrs


class ExamMarkSheetRowSerializer(serializers.Serializer):
    student = serializers.PrimaryKeyRelatedField(queryset=Student.objects.all())
    total_marks = serializers.IntegerField(min_value=1)
    scored = serializers.DecimalField(max_digits=6, decimal_places=2, min_value=0, required=False)
    absent = serializers.BooleanField(required=False, default=False)
    comment = serializers.CharField(max_length=500, required=False, allow_blank=True, default='')

    def validate(self, attrs):
        if attrs['absent']:
            attrs['scored'] = 0
        elif 'scored' not in attrs:
            raise serializers.ValidationError({'scored': 'Enter the score, or mark the learner absent.'})
        if attrs['scored'] > attrs['total_marks']:
            raise serializers.ValidationError({'scored': 'Score cannot exceed total marks.'})
        return attrs


class ExamMarkSheetSerializer(serializers.Serializer):
    exam = serializers.PrimaryKeyRelatedField(queryset=Exam.objects.all())
    school_class = serializers.PrimaryKeyRelatedField(queryset=SchoolClass.objects.all())
    subject = serializers.PrimaryKeyRelatedField(queryset=Subject.objects.all())
    marks = ExamMarkSheetRowSerializer(many=True, allow_empty=False)

    def validate(self, attrs):
        exam = attrs['exam']
        school_class = attrs['school_class']
        subject = attrs['subject']
        rows = attrs['marks']
        if not exam.classes.filter(pk=school_class.pk).exists():
            raise serializers.ValidationError({'school_class': 'This class is not assigned to the selected exam.'})
        if not exam.subjects.filter(pk=subject.pk).exists():
            raise serializers.ValidationError({'subject': 'This subject is not assigned to the selected exam.'})

        student_ids = [row['student'].pk for row in rows]
        if len(student_ids) != len(set(student_ids)):
            raise serializers.ValidationError({'marks': 'A student can appear only once in a mark sheet.'})
        if any(row['student'].school_class_id != school_class.pk for row in rows):
            raise serializers.ValidationError({'marks': 'Every student must belong to the selected class.'})

        request = self.context.get('request')
        if request and portal_role(request.user) == 'teacher':
            if exam.results_published:
                raise serializers.ValidationError({'detail': 'Published marks can only be changed by an administrator.'})
            if not TeacherSubjectClass.objects.filter(
                teacher__user=request.user,
                school_class=school_class,
                subject=subject,
            ).exists():
                raise serializers.ValidationError({'detail': 'You can only enter marks for your allocated class and subject.'})
        elif request and not is_admin(request.user):
            raise serializers.ValidationError({'detail': 'Your account cannot enter examination marks.'})
        return attrs


class MarkSubmissionSerializer(serializers.ModelSerializer):
    exam_name = serializers.CharField(source='exam.name', read_only=True)
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    class_name = serializers.CharField(source='school_class.name', read_only=True)

    class Meta:
        model = MarkSubmission
        fields = ['id', 'exam', 'exam_name', 'subject', 'subject_name', 'school_class', 'class_name',
                  'teacher_name', 'note', 'submitted_at']


def _person_name(user):
    """The commenter's full name, falling back to their username when no name is set."""
    if user is None:
        return None
    return user.get_full_name().strip() or user.get_username()


class ReportCardReviewSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source='student.name', read_only=True)
    school_class = serializers.IntegerField(source='student.school_class_id', read_only=True)
    class_name = serializers.CharField(source='student.school_class.name', read_only=True)
    class_teacher_name = serializers.SerializerMethodField()
    principal_name = serializers.SerializerMethodField()
    def get_class_teacher_name(self, obj):
        return _person_name(obj.class_teacher_submitted_by)

    def get_principal_name(self, obj):
        return _person_name(obj.principal_reviewed_by)

    class_teacher_signature_url = serializers.SerializerMethodField()
    principal_signature_url = serializers.SerializerMethodField()

    @staticmethod
    def _signature_url(user):
        signature = getattr(user, 'signature', None) if user else None
        return signature.image.url if signature and signature.image else None

    def get_class_teacher_signature_url(self, obj):
        return self._signature_url(obj.class_teacher_submitted_by)

    def get_principal_signature_url(self, obj):
        return self._signature_url(obj.principal_reviewed_by)

    class Meta:
        model = ReportCardReview
        fields = [
            'id', 'exam', 'student', 'student_name', 'school_class', 'class_name',
            'class_teacher_comment', 'principal_comment', 'class_teacher_submitted_at',
            'class_teacher_submitted_by', 'class_teacher_name', 'principal_reviewed_at',
            'principal_reviewed_by', 'principal_name', 'next_term_begins',
            'class_teacher_signature_url', 'principal_signature_url',
        ]
        read_only_fields = [
            'id', 'exam', 'student', 'student_name', 'school_class', 'class_name',
            'class_teacher_submitted_at', 'class_teacher_submitted_by', 'class_teacher_name',
            'principal_reviewed_at', 'principal_reviewed_by', 'principal_name', 'next_term_begins',
            'class_teacher_signature_url', 'principal_signature_url',
        ]


class ReportCardCommentRowSerializer(serializers.Serializer):
    student = serializers.PrimaryKeyRelatedField(queryset=Student.objects.all())
    comment = serializers.CharField(max_length=2000, allow_blank=True, trim_whitespace=True)


class ReportCardCommentBatchSerializer(serializers.Serializer):
    exam = serializers.PrimaryKeyRelatedField(queryset=Exam.objects.all())
    school_class = serializers.PrimaryKeyRelatedField(queryset=SchoolClass.objects.all())
    comments = ReportCardCommentRowSerializer(many=True, allow_empty=False)
    # Optional so comments can be saved before the date is known; it is required to submit the class.
    next_term_begins = serializers.DateField(required=False, allow_null=True)

    def validate(self, attrs):
        student_ids = [row['student'].pk for row in attrs['comments']]
        if len(student_ids) != len(set(student_ids)):
            raise serializers.ValidationError({'comments': 'A learner can appear only once.'})
        school_class = attrs['school_class']
        if any(student.school_class_id != school_class.pk for student in (row['student'] for row in attrs['comments'])):
            raise serializers.ValidationError({'comments': 'Every learner must belong to the selected class.'})
        if not attrs['exam'].classes.filter(pk=school_class.pk).exists():
            raise serializers.ValidationError({'school_class': 'This class is not assigned to the selected exam.'})
        return attrs


class ReportCardClassSubmitSerializer(serializers.Serializer):
    exam = serializers.PrimaryKeyRelatedField(queryset=Exam.objects.all())
    school_class = serializers.PrimaryKeyRelatedField(queryset=SchoolClass.objects.all())

    def validate(self, attrs):
        if not attrs['exam'].classes.filter(pk=attrs['school_class'].pk).exists():
            raise serializers.ValidationError({'school_class': 'This class is not assigned to the selected exam.'})
        return attrs
