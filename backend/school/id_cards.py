"""Student ID cards: class teachers take or upload each learner's photo and issue the card; administrators see
every card, can withdraw or reissue one, and read the log of every change."""
import mimetypes

from django.db import transaction
from django.db.models import Q
from django.http import FileResponse, Http404
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from core.permissions import IsPortalAdmin
from core.roles import display_name, is_admin, portal_role
from core.upload_validation import validate_upload

from .models import Student, StudentIdCard, StudentIdCardLog

PHOTO_EXTENSIONS = frozenset({'.jpg', '.jpeg', '.png', '.webp'})
MAX_PHOTO_BYTES = 3 * 1024 * 1024  # the app shrinks camera photos to a few hundred KB first


def is_class_teacher_of(user, student):
    if portal_role(user) != 'teacher':
        return False
    teacher_id = getattr(getattr(student.school_class, 'class_teacher', None), 'user_id', None)
    return bool(teacher_id and teacher_id == user.pk)


def can_manage(user, student):
    return is_admin(user) or is_class_teacher_of(user, student)


def write_log(card, student, user, action, detail=''):
    return StudentIdCardLog.objects.create(
        card=card,
        student=student,
        student_number=student.student_id,
        student_name=student.name,
        class_name=student.school_class.name if student.school_class_id else '',
        actor=user,
        actor_name=display_name(user),
        action=action,
        detail=detail[:500],
    )


def card_payload(student, card):
    account = student.user
    return {
        'student': student.pk,
        'student_id': student.student_id,
        'name': student.name,
        'gender': student.gender,
        'class_id': student.school_class_id,
        'class_name': student.school_class.name if student.school_class_id else '',
        'has_photo': bool(card and card.photo),
        'photo_updated_at': card.photo_updated_at if card else None,
        'status': card.status if card else 'pending',
        'issued_at': card.issued_at if card else None,
        'issued_by': display_name(card.issued_by) if card and card.issued_by_id else None,
        'reissue_count': card.reissue_count if card else 0,
        'date_of_birth': student.date_of_birth,
        'has_account': bool(account),
        'account_username': account.username if account else None,
        'account_email': (account.email or None) if account else None,
        'guardians': [link.parent.name for link in student.parents_link.all()],
    }


def log_payload(entry):
    return {
        'id': entry.id,
        'student': entry.student_id,
        'student_number': entry.student_number,
        'student_name': entry.student_name,
        'class_name': entry.class_name,
        'actor_name': entry.actor_name,
        'action': entry.action,
        'action_label': entry.get_action_display(),
        'detail': entry.detail,
        'created_at': entry.created_at,
    }


class StudentIdCardViewSet(viewsets.ViewSet):
    """Lookups are by the learner's database id (the same id the students API uses)."""

    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    # --- scoping -----------------------------------------------------------------
    def _students(self):
        queryset = Student.objects.select_related(
            'school_class', 'school_class__class_teacher', 'id_card', 'id_card__issued_by', 'user',
        ).prefetch_related('parents_link__parent')
        user = self.request.user
        if is_admin(user):
            return queryset
        role = portal_role(user)
        if role == 'teacher':
            return queryset.filter(school_class__class_teacher__user=user)
        if role == 'student':
            return queryset.filter(user=user)
        if role == 'parent':
            return queryset.filter(parents_link__parent__user=user).distinct()
        return queryset.none()

    def _student(self, pk):
        try:
            return self._students().get(pk=pk)
        except (Student.DoesNotExist, ValueError):
            raise Http404

    def _card(self, student):
        card, _ = StudentIdCard.objects.get_or_create(student=student)
        return card

    # --- list --------------------------------------------------------------------
    def list(self, request):
        if portal_role(request.user) not in {'admin', 'teacher', 'student', 'parent'}:
            raise PermissionDenied('You do not have access to ID cards.')
        students = self._students().filter(status='Active')
        class_id = request.query_params.get('class')
        if class_id and class_id.isdigit():
            students = students.filter(school_class_id=int(class_id))
        search = (request.query_params.get('search') or '').strip()
        if search:
            students = students.filter(Q(name__icontains=search) | Q(student_id__icontains=search))
        wanted = request.query_params.get('status')
        if wanted in {'pending', 'issued', 'revoked'}:
            students = students.filter(id_card__status=wanted) if wanted != 'pending' else students.filter(
                Q(id_card__isnull=True) | Q(id_card__status='pending'))
        if request.query_params.get('photo') == 'missing':
            students = students.filter(Q(id_card__isnull=True) | Q(id_card__photo=''))
        students = students.order_by('school_class__name', 'name')
        rows = [card_payload(student, getattr(student, 'id_card', None)) for student in students]
        return Response(rows)

    # --- photo -------------------------------------------------------------------
    @action(detail=True, methods=['get', 'post', 'delete'], url_path='photo')
    def photo(self, request, pk=None):
        student = self._student(pk)
        if request.method == 'GET':
            card = getattr(student, 'id_card', None)
            if not card or not card.photo:
                raise Http404
            try:
                handle = card.photo.open('rb')
            except FileNotFoundError:
                raise Http404
            response = FileResponse(handle, content_type=mimetypes.guess_type(card.photo.name)[0] or 'application/octet-stream')
            response['Cache-Control'] = 'private, no-store'
            response['X-Content-Type-Options'] = 'nosniff'
            return response

        if not can_manage(request.user, student):
            raise PermissionDenied('Only the class teacher or an administrator can change this learner\'s ID photo.')

        if request.method == 'DELETE':
            with transaction.atomic():
                card = self._card(student)
                if not card.photo:
                    return Response(card_payload(student, card))
                card.photo.delete(save=False)
                card.photo = ''
                card.photo_updated_at = timezone.now()
                card.photo_updated_by = request.user
                card.save()
                write_log(card, student, request.user, 'photo_removed')
            return Response(card_payload(student, card))

        image = request.FILES.get('photo')
        if image is None:
            raise ValidationError({'photo': 'Take or choose a photo first.'})
        if image.size > MAX_PHOTO_BYTES:
            raise ValidationError({'photo': 'The photo must be smaller than 3 MB.'})
        validate_upload(image, PHOTO_EXTENSIONS, 'photo')
        with transaction.atomic():
            card = self._card(student)
            replaced = bool(card.photo)
            if replaced:
                card.photo.delete(save=False)
            card.photo = image
            card.photo_updated_at = timezone.now()
            card.photo_updated_by = request.user
            card.save()
            write_log(card, student, request.user, 'photo_changed' if replaced else 'photo_added')
        return Response(card_payload(student, card), status=status.HTTP_200_OK)

    # --- issue / withdraw --------------------------------------------------------
    @action(detail=True, methods=['post'], url_path='issue')
    def issue(self, request, pk=None):
        student = self._student(pk)
        if not can_manage(request.user, student):
            raise PermissionDenied('Only the class teacher or an administrator can issue this learner\'s ID card.')
        reason = str(request.data.get('reason') or '').strip()
        with transaction.atomic():
            card = self._card(student)
            if not card.photo:
                raise ValidationError({'detail': 'Add the learner\'s photo before issuing the card.'})
            if card.status == 'issued' and not reason:
                raise ValidationError({'reason': 'This card is already issued. Say why a replacement is needed.'})
            if card.status == 'pending':
                card.status = 'issued'
                action_name = 'issued'
            else:
                if not reason:
                    raise ValidationError({'reason': 'Say why a replacement is needed.'})
                card.status = 'issued'
                card.reissue_count += 1
                action_name = 'reissued'
            card.issued_at = timezone.now()
            card.issued_by = request.user
            card.save()
            write_log(card, student, request.user, action_name, reason)
        return Response(card_payload(student, card))

    @action(detail=True, methods=['post'], url_path='revoke', permission_classes=[IsPortalAdmin])
    def revoke(self, request, pk=None):
        student = self._student(pk)
        reason = str(request.data.get('reason') or '').strip()
        if not reason:
            raise ValidationError({'reason': 'Say why this card is being withdrawn (lost, stolen, left the school).'})
        with transaction.atomic():
            card = self._card(student)
            if card.status != 'issued':
                raise ValidationError({'detail': 'Only an issued card can be withdrawn.'})
            card.status = 'revoked'
            card.save()
            write_log(card, student, request.user, 'revoked', reason)
        return Response(card_payload(student, card))

    # --- log ---------------------------------------------------------------------
    @action(detail=False, methods=['get'], url_path='logs', permission_classes=[IsPortalAdmin])
    def logs(self, request):
        entries = StudentIdCardLog.objects.all()
        params = request.query_params
        if params.get('student', '').isdigit():
            entries = entries.filter(student_id=int(params['student']))
        if params.get('action'):
            entries = entries.filter(action=params['action'])
        search = (params.get('search') or '').strip()
        if search:
            entries = entries.filter(
                Q(student_name__icontains=search) | Q(student_number__icontains=search) | Q(actor_name__icontains=search))
        from rest_framework.pagination import PageNumberPagination

        paginator = PageNumberPagination()
        paginator.page_size = 50
        page = paginator.paginate_queryset(entries, request)
        return paginator.get_paginated_response([log_payload(entry) for entry in page])
