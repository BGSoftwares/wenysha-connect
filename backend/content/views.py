from pathlib import Path
import mimetypes

from core.sections import SECONDARY, active_section
from django.db import transaction
from django.db.models import Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from core.roles import display_name, is_admin, portal_role
from core.permissions import IsAdminOrReadOnly, IsPortalAdmin
from parents.models import StudentParent
from school.models import SchoolClass, Student, Teacher, TeacherSubjectClass
from .models import (
    GalleryItem, HeroCarouselConfig, Announcement, ContactMessage, StaffMember, LearningMaterial,
    LearningAssignment, LearningSubmission,
)
from .serializers import (
    GalleryItemSerializer,
    AnnouncementSerializer,
    ContactMessageSerializer,
    StaffMemberSerializer,
    LearningMaterialSerializer,
    LearningAssignmentSerializer,
    LearningSubmissionSerializer,
    LearningSubmissionReviewSerializer,
)


class GalleryItemViewSet(viewsets.ModelViewSet):
    queryset = GalleryItem.objects.all()
    serializer_class = GalleryItemSerializer
    filterset_fields = ['category', 'item_type', 'show_on_homepage']
    permission_classes = [IsAdminOrReadOnly]

    def perform_create(self, serializer):
        item = serializer.save()
        if item.show_on_homepage:
            HeroCarouselConfig.objects.update_or_create(pk=1, defaults={'initialized': True})

    def perform_update(self, serializer):
        item = serializer.save()
        if item.show_on_homepage:
            HeroCarouselConfig.objects.update_or_create(pk=1, defaults={'initialized': True})

    def perform_destroy(self, instance):
        if instance.media_file:
            instance.media_file.delete(save=False)
        instance.delete()

    @action(detail=False, methods=['get'], permission_classes=[permissions.AllowAny])
    def carousel(self, request):
        slides = GalleryItem.objects.filter(show_on_homepage=True).order_by('display_order', 'id')
        config = HeroCarouselConfig.objects.filter(pk=1).first()
        return Response({
            'managed': bool((config and config.initialized) or slides.exists()),
            'slides': self.get_serializer(slides, many=True).data,
        })

    @action(detail=False, methods=['post'], url_path='initialize-carousel')
    def initialize_carousel(self, request):
        if not is_admin(request.user):
            raise PermissionDenied('Only administrators can initialize the homepage carousel.')

        default_slides = request.data.get('slides', []) if isinstance(request.data, dict) else None
        if (
            not isinstance(default_slides, list)
            or not default_slides
            or len(default_slides) > 40
            or any(not isinstance(slide, dict) for slide in default_slides)
        ):
            return Response({'detail': 'Provide up to 40 default carousel images.'}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            config, _ = HeroCarouselConfig.objects.get_or_create(pk=1)
            config = HeroCarouselConfig.objects.select_for_update().get(pk=config.pk)
            if not config.initialized:
                for index, slide in enumerate(default_slides):
                    serializer = self.get_serializer(data={
                        'title': slide.get('title', ''),
                        'category': 'Hero Carousel',
                        'item_type': 'image',
                        'image_url': slide.get('image_url', ''),
                        'description': slide.get('description', ''),
                        'show_on_homepage': True,
                        'display_order': index,
                        'display_mode': slide.get('display_mode', 'cover'),
                    })
                    serializer.is_valid(raise_exception=True)
                    serializer.save()
                config.initialized = True
                config.save(update_fields=['initialized'])

        return self.carousel(request)

    @action(detail=True, methods=['get'], url_path='media', permission_classes=[permissions.AllowAny])
    def media(self, request, pk=None):
        item = self.get_object()
        if not item.media_file:
            return Response({'detail': 'No uploaded media is attached to this gallery item.'}, status=status.HTTP_404_NOT_FOUND)
        content_type = mimetypes.guess_type(item.media_file.name)[0] or 'application/octet-stream'
        response = FileResponse(
            item.media_file.open('rb'),
            as_attachment=False,
            filename=Path(item.media_file.name).name,
            content_type=content_type,
        )
        response['X-Content-Type-Options'] = 'nosniff'
        response['Content-Security-Policy'] = "default-src 'none'; sandbox"
        return response


class AnnouncementViewSet(viewsets.ModelViewSet):
    queryset = Announcement.objects.all()
    serializer_class = AnnouncementSerializer
    filterset_fields = ['category', 'important']
    permission_classes = [IsAdminOrReadOnly]


class ContactMessageViewSet(viewsets.ModelViewSet):
    queryset = ContactMessage.objects.all()
    serializer_class = ContactMessageSerializer
    # Allow unauthenticated POST for contact form
    permission_classes = [permissions.AllowAny]

    def get_permissions(self):
        if self.action == 'create':
            return [permissions.AllowAny()]
        return [IsPortalAdmin()]


class StaffMemberViewSet(viewsets.ModelViewSet):
    queryset = StaffMember.objects.all().order_by('id')
    serializer_class = StaffMemberSerializer
    permission_classes = [IsAdminOrReadOnly]


class LearningMaterialViewSet(viewsets.ModelViewSet):
    queryset = LearningMaterial.objects.all()
    serializer_class = LearningMaterialSerializer
    permission_classes = [permissions.IsAuthenticated]
    filterset_fields = ['subject_name', 'class_name', 'visibility']

    @action(detail=True, methods=['get'], url_path='file')
    def file_download(self, request, pk=None):
        material = self.get_object()
        if not material.file:
            return Response({'detail': 'This material has no uploaded file.'}, status=status.HTTP_404_NOT_FOUND)
        try:
            response = FileResponse(
                material.file.open('rb'),
                as_attachment=True,
                filename=Path(material.file.name).name,
            )
        except OSError:
            return Response({'detail': 'The material file is unavailable.'}, status=status.HTTP_404_NOT_FOUND)
        response['X-Content-Type-Options'] = 'nosniff'
        response['Content-Security-Policy'] = "default-src 'none'; sandbox"
        return response

    @action(detail=True, methods=['get'], url_path='public-file', permission_classes=[permissions.AllowAny])
    def public_file(self, request, pk=None):
        # Older gallery uploads were stored as learning materials. Expose only
        # image/video files explicitly linked from a public GalleryItem.
        material = get_object_or_404(LearningMaterial, pk=pk, subject_name='School Gallery')
        is_linked_from_gallery = GalleryItem.objects.filter(
            image_url__contains=f'/materials/{material.pk}/file'
        ).exists()
        if not is_linked_from_gallery or not material.file:
            return Response({'detail': 'The public gallery file is unavailable.'}, status=status.HTTP_404_NOT_FOUND)

        content_type = mimetypes.guess_type(material.file.name)[0] or 'application/octet-stream'
        if not content_type.startswith(('image/', 'video/')):
            return Response({'detail': 'The public gallery file is unavailable.'}, status=status.HTTP_404_NOT_FOUND)
        response = FileResponse(
            material.file.open('rb'),
            as_attachment=False,
            filename=Path(material.file.name).name,
            content_type=content_type,
        )
        response['X-Content-Type-Options'] = 'nosniff'
        response['Content-Security-Policy'] = "default-src 'none'; sandbox"
        return response

    def get_queryset(self):
        user = self.request.user
        if is_admin(user):
            return LearningMaterial.objects.all()

        role = portal_role(user)
        if role == 'accounts':
            return LearningMaterial.objects.filter(visibility='staff')
        if role == 'teacher':
            class_teacher_names = SchoolClass.objects.filter(
                class_teacher__user=user
            ).values_list('name', flat=True)
            assigned_pairs = TeacherSubjectClass.objects.filter(
                teacher__user=user
            ).select_related('school_class', 'subject')
            pair_filter = Q(pk__in=[])
            for allocation in assigned_pairs:
                pair_filter |= Q(
                    class_name=allocation.school_class.name,
                    subject_name=allocation.subject.name,
                )
            return LearningMaterial.objects.filter(
                Q(visibility='class', class_name__in=class_teacher_names)
                | (Q(visibility='class') & pair_filter)
                | Q(uploaded_by_user=user, visibility='staff')
            ).distinct()
        if role == 'student':
            student = Student.objects.filter(user=user).select_related('school_class').first()
            if student:
                return LearningMaterial.objects.filter(
                    visibility='class', class_name=student.school_class.name
                )
        if role == 'parent':
            child_class_names = Student.objects.filter(
                pk__in=StudentParent.objects.filter(parent__user=user).values_list('student_id', flat=True)
            ).values_list('school_class__name', flat=True)
            return LearningMaterial.objects.filter(visibility='class', class_name__in=child_class_names)
        return LearningMaterial.objects.none()

    def _require_uploader(self):
        role = portal_role(self.request.user)
        if role not in {'admin', 'teacher', 'accounts'}:
            raise PermissionDenied('Only administrators, teachers, and accounts staff can upload learning materials.')
        return role

    def _validate_teacher_allocation(self, role, class_name, subject_name):
        if role != 'teacher':
            return
        allowed = TeacherSubjectClass.objects.filter(
            teacher__user=self.request.user,
            school_class__name=class_name,
            subject__name=subject_name,
        ).exists()
        if not allowed:
            allowed = SchoolClass.objects.filter(
                name=class_name,
                class_teacher__user=self.request.user,
            ).exists()
        if not allowed:
            raise PermissionDenied('You can only upload materials for subjects and classes assigned to you.')

    def perform_create(self, serializer):
        role = self._require_uploader()
        class_name = serializer.validated_data.get('class_name', '')
        subject_name = serializer.validated_data.get('subject_name', '')
        self._validate_teacher_allocation(role, class_name, subject_name)
        visibility = 'staff' if role == 'accounts' else serializer.validated_data.get('visibility', 'class')
        serializer.save(
            visibility=visibility,
            section=active_section(self.request) or SECONDARY,
            uploaded_by=display_name(self.request.user),
            uploaded_by_user=self.request.user,
        )

    def perform_update(self, serializer):
        role = self._require_uploader()
        material = self.get_object()
        user = self.request.user
        if not is_admin(user) and material.uploaded_by_user_id != user.pk:
            raise PermissionDenied('You can only update materials that you uploaded.')
        class_name = serializer.validated_data.get('class_name', material.class_name)
        subject_name = serializer.validated_data.get('subject_name', material.subject_name)
        self._validate_teacher_allocation(role, class_name, subject_name)
        old_file = material.file
        visibility = 'staff' if role == 'accounts' else serializer.validated_data.get('visibility', material.visibility)
        updated = serializer.save(visibility=visibility)
        if old_file and old_file.name and old_file.name != getattr(updated.file, 'name', ''):
            old_file.delete(save=False)

    def perform_destroy(self, instance):
        role = self._require_uploader()
        if not is_admin(self.request.user) and instance.uploaded_by_user_id != self.request.user.pk:
            raise PermissionDenied('You can only delete materials that you uploaded.')
        if instance.file and instance.file.name:
            instance.file.delete(save=False)
        instance.delete()


class LearningAssignmentViewSet(viewsets.ModelViewSet):
    queryset = LearningAssignment.objects.select_related(
        'school_class', 'subject', 'teacher'
    ).all()
    serializer_class = LearningAssignmentSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        user = self.request.user
        queryset = super().get_queryset()
        if is_admin(user):
            return queryset
        role = portal_role(user)
        if role == 'teacher':
            return queryset.filter(teacher__user=user)
        if role == 'student':
            student = Student.objects.filter(user=user).only('school_class_id').first()
            if student:
                return queryset.filter(school_class_id=student.school_class_id, is_published=True)
        if role == 'parent':
            child_class_ids = Student.objects.filter(
                pk__in=StudentParent.objects.filter(parent__user=user).values_list('student_id', flat=True)
            ).values_list('school_class_id', flat=True)
            return queryset.filter(school_class_id__in=child_class_ids, is_published=True)
        return queryset.none()

    def _validate_teacher_allocation(self, teacher, school_class, subject):
        if not TeacherSubjectClass.objects.filter(
            teacher=teacher, school_class=school_class, subject=subject
        ).exists():
            raise PermissionDenied('You can only publish assignments for subjects and classes assigned to you.')

    @action(detail=True, methods=['get'], url_path='attachment')
    def attachment_download(self, request, pk=None):
        assignment = self.get_object()
        if not assignment.attachment:
            return Response({'detail': 'This assignment has no attached file.'}, status=status.HTTP_404_NOT_FOUND)
        try:
            response = FileResponse(
                assignment.attachment.open('rb'),
                as_attachment=True,
                filename=Path(assignment.attachment.name).name,
            )
        except OSError:
            return Response({'detail': 'The assignment file is unavailable.'}, status=status.HTTP_404_NOT_FOUND)
        response['X-Content-Type-Options'] = 'nosniff'
        response['Content-Security-Policy'] = "default-src 'none'; sandbox"
        return response

    def perform_create(self, serializer):
        user = self.request.user
        role = portal_role(user)
        if role == 'teacher':
            teacher = Teacher.objects.filter(user=user).first()
            if not teacher:
                raise PermissionDenied('Your teacher account is not linked to a teacher record yet.')
            self._validate_teacher_allocation(
                teacher,
                serializer.validated_data['school_class'],
                serializer.validated_data['subject'],
            )
        elif is_admin(user):
            teacher_id = self.request.data.get('teacher')
            teacher = Teacher.objects.filter(pk=teacher_id).first() if teacher_id else None
            if not teacher:
                raise PermissionDenied('Select the teacher responsible for this assignment.')
            self._validate_teacher_allocation(
                teacher,
                serializer.validated_data['school_class'],
                serializer.validated_data['subject'],
            )
        else:
            raise PermissionDenied('Only teachers and administrators can create assignments.')
        serializer.save(teacher=teacher)

    def perform_update(self, serializer):
        user = self.request.user
        assignment = self.get_object()
        if not is_admin(user):
            if portal_role(user) != 'teacher' or assignment.teacher.user_id != user.pk:
                raise PermissionDenied('You can only update assignments that you created.')
            self._validate_teacher_allocation(
                assignment.teacher,
                serializer.validated_data.get('school_class', assignment.school_class),
                serializer.validated_data.get('subject', assignment.subject),
            )
        old_file = assignment.attachment
        updated = serializer.save()
        if old_file and old_file.name and old_file.name != getattr(updated.attachment, 'name', ''):
            old_file.delete(save=False)

    def perform_destroy(self, instance):
        if not is_admin(self.request.user) and (
            portal_role(self.request.user) != 'teacher' or instance.teacher.user_id != self.request.user.pk
        ):
            raise PermissionDenied('You can only delete assignments that you created.')
        for submission in instance.submissions.all():
            if submission.attachment and submission.attachment.name:
                submission.attachment.delete(save=False)
        if instance.attachment and instance.attachment.name:
            instance.attachment.delete(save=False)
        instance.delete()


class LearningSubmissionViewSet(viewsets.ModelViewSet):
    queryset = LearningSubmission.objects.select_related(
        'assignment__school_class', 'assignment__subject', 'assignment__teacher', 'student'
    ).all()
    serializer_class = LearningSubmissionSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @action(detail=True, methods=['post'], url_path='review')
    def review(self, request, pk=None):
        submission = self.get_object()
        if not is_admin(request.user) and (
            portal_role(request.user) != 'teacher' or submission.assignment.teacher.user_id != request.user.pk
        ):
            raise PermissionDenied('Only the assigned teacher or an administrator can review this work.')
        review_serializer = LearningSubmissionReviewSerializer(data=request.data)
        review_serializer.is_valid(raise_exception=True)
        for field, value in review_serializer.validated_data.items():
            setattr(submission, field, value)
        submission.reviewed_at = timezone.now()
        submission.save(update_fields=[*review_serializer.validated_data.keys(), 'reviewed_at'])
        return Response(self.get_serializer(submission).data)

    @action(detail=True, methods=['get'], url_path='attachment')
    def attachment_download(self, request, pk=None):
        submission = self.get_object()
        if not submission.attachment:
            return Response({'detail': 'This submission has no attached file.'}, status=status.HTTP_404_NOT_FOUND)
        try:
            response = FileResponse(
                submission.attachment.open('rb'),
                as_attachment=True,
                filename=Path(submission.attachment.name).name,
            )
        except OSError:
            return Response({'detail': 'The submission file is unavailable.'}, status=status.HTTP_404_NOT_FOUND)
        response['X-Content-Type-Options'] = 'nosniff'
        response['Content-Security-Policy'] = "default-src 'none'; sandbox"
        return response

    def get_queryset(self):
        user = self.request.user
        queryset = super().get_queryset()
        if is_admin(user):
            visible = queryset
        elif portal_role(user) == 'teacher':
            visible = queryset.filter(assignment__teacher__user=user)
        elif portal_role(user) == 'student':
            visible = queryset.filter(student__user=user)
        elif portal_role(user) == 'parent':
            linked_student_ids = StudentParent.objects.filter(parent__user=user).values_list('student_id', flat=True)
            visible = queryset.filter(student_id__in=linked_student_ids)
        else:
            return queryset.none()
        assignment_id = self.request.query_params.get('assignment')
        if assignment_id:
            visible = visible.filter(assignment_id=assignment_id)
        return visible

    def perform_create(self, serializer):
        user = self.request.user
        if portal_role(user) != 'student':
            raise PermissionDenied('Only students can submit assignments.')
        student = Student.objects.filter(user=user).select_related('school_class').first()
        assignment = serializer.validated_data['assignment']
        if not student or assignment.school_class_id != student.school_class_id or not assignment.is_published:
            raise PermissionDenied('This assignment is not available to your student account.')
        if LearningSubmission.objects.filter(assignment=assignment, student=student).exists():
            raise PermissionDenied('You already submitted this assignment. Update your existing submission to resubmit.')
        serializer.save(student=student)

    def perform_update(self, serializer):
        submission = self.get_object()
        if portal_role(self.request.user) != 'student' or submission.student.user_id != self.request.user.pk:
            raise PermissionDenied('You can only update your own assignment submissions.')
        assignment = serializer.validated_data.get('assignment', submission.assignment)
        if assignment.school_class_id != submission.student.school_class_id or not assignment.is_published:
            raise PermissionDenied('You can only submit work for assignments published to your class.')
        old_file = submission.attachment
        updated = serializer.save(assignment=assignment, teacher_feedback='', score=None, reviewed_at=None)
        if old_file and old_file.name and old_file.name != getattr(updated.attachment, 'name', ''):
            old_file.delete(save=False)

    def perform_destroy(self, instance):
        if not is_admin(self.request.user):
            raise PermissionDenied('Only an administrator can remove assignment submissions.')
        if instance.attachment and instance.attachment.name:
            instance.attachment.delete(save=False)
        instance.delete()
