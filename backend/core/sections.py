"""
School sections: Secondary and Primary share one system, but every sign-in picks one section and the server only shows
that section's classes, learners, families and money.

How it works
- Each class carries a section. A learner's section is their class's section, so everything hanging off a learner
  (invoices, payments, attendance, results, ...) is scoped through that one link.
- Each account is allowed into one or both sections (administrators: both).
- Sign-in records the chosen section in the signed token. The browser cannot change it; switching school re-issues tokens.
- `install_section_scoping()` wraps DRF's `filter_queryset` once, so every list *and* detail lookup of every viewset is
  scoped, including viewsets that set their own filter_backends. `SCOPE_PATHS` lists each scoped model; a test fails if a
  model that points at a learner or class is neither listed nor deliberately exempted.
"""
from django.db.models import Q

from core.roles import is_admin

SECONDARY = 'secondary'
PRIMARY = 'primary'
SECTIONS = (SECONDARY, PRIMARY)
SECTION_CHOICES = [(SECONDARY, 'Secondary School'), (PRIMARY, 'Primary School')]
SECTION_LABELS = dict(SECTION_CHOICES)

_STUDENT = 'student__school_class__section'
_INVOICE = 'invoice__student__school_class__section'

# model label -> ORM path to SchoolClass.section
SCOPE_PATHS = {
    'school.SchoolClass': 'section',
    'school.Student': 'school_class__section',
    'school.TeacherSubjectClass': 'school_class__section',
    'school.Assessment': 'school_class__section',
    'school.Timetable': 'school_class__section',
    'school.Grade': _STUDENT,
    'school.StudentFee': _STUDENT,
    'school.Payment': 'student_fee__' + _STUDENT,
    'school.Attendance': _STUDENT,
    'school.StudentIdCard': _STUDENT,
    'school.StudentIdCardLog': _STUDENT,
    'notices.Notice': 'section',
    'content.LearningMaterial': 'section',
    'content.LearningAssignment': 'school_class__section',
    'content.LearningSubmission': 'assignment__school_class__section',
    'attendance.AttendanceNotification': 'student__school_class__section',
    'attendance.AttendanceRecord': _STUDENT,
    'attendance.AttendanceExcuse': _STUDENT,
    'attendance.AttendanceAuditLog': _STUDENT,
    'attendance.AttendanceTermSummary': _STUDENT,
    'attendance.AttendanceReportSnapshot': _STUDENT,
    'exams.ExamSchedule': 'school_class__section',
    'exams.MarkSubmission': 'school_class__section',
    'exams.ReportCardReview': _STUDENT,
    'exams.ExamMark': _STUDENT,
    'exams.PublishedRanking': _STUDENT,
    'finance.Invoice': _STUDENT,
    'finance.Discount': _STUDENT,
    'finance.Payment': _INVOICE,
    'finance.OnlinePayment': _INVOICE,
    'hostel.RoomStudent': _STUDENT,
    'hostel.HostelRequest': _STUDENT,
    'library.Borrowing': _STUDENT,
    'parents.StudentParent': _STUDENT,
}

# Models that point at a learner or class but are deliberately shared (or scoped by hand below). Reviewed in phases 2 to 4.
SPECIAL = {'school.Teacher', 'parents.Parent'}
# Decided, not forgotten: these are scoped in the phase that builds the Primary version of the module.
DEFERRED = {
    'exams.Exam',               # phase 4: results and report cards
}

EXEMPT = {
    'finance.BankDeposit',  # invoice is optional: unassigned bank deposits are shared until phase 3 gives fees a section
}


def allowed_sections(user):
    """Sections this account may sign into."""
    if not getattr(user, 'is_authenticated', False):
        return []
    if is_admin(user):
        return list(SECTIONS)
    profile = getattr(user, 'profile', None)
    if profile is None:
        return [SECONDARY]  # accounts created before profiles/sections existed stay in the original school
    allowed = []
    if profile.secondary_access:
        allowed.append(SECONDARY)
    if profile.primary_access:
        allowed.append(PRIMARY)
    return allowed


def active_section(request):
    """The section this request is working in, or None when the account may not use the section its token names."""
    user = getattr(request, 'user', None)
    token = getattr(request, 'auth', None)
    claim = token.get('section') if hasattr(token, 'get') else None
    section = claim if claim in SECTIONS else SECONDARY  # sessions started before sections existed are Secondary
    return section if section in allowed_sections(user) else None


def scope_queryset(queryset, request):
    """Limit a queryset to the request's section. Models that are not section-scoped pass through unchanged."""
    user = getattr(request, 'user', None)
    if not getattr(user, 'is_authenticated', False):
        return queryset
    label = queryset.model._meta.label
    if label not in SCOPE_PATHS and label not in SPECIAL:
        return queryset
    section = active_section(request)
    if section is None:
        return queryset.none()
    if label == 'school.Teacher':
        access = 'user__profile__primary_access' if section == PRIMARY else 'user__profile__secondary_access'
        condition = Q(**{access: True})
        if section == SECONDARY:
            condition |= Q(user__isnull=True)  # teachers without an account have always been Secondary
        return queryset.filter(condition)
    if label == 'parents.Parent':
        return queryset.filter(students_link__student__school_class__section=section).distinct()
    return queryset.filter(**{SCOPE_PATHS[label]: section})


_installed = False


def install_section_scoping():
    """Make every DRF viewset's filter_queryset section-aware (idempotent)."""
    global _installed
    if _installed:
        return
    from rest_framework.generics import GenericAPIView

    original = GenericAPIView.filter_queryset

    def filter_queryset(self, queryset):
        return scope_queryset(original(self, queryset), self.request)

    GenericAPIView.filter_queryset = filter_queryset
    _installed = True


def in_active_section(request, school_class):
    """True when a class (and so its learners) belongs to the section this request is working in."""
    section = active_section(request)
    return section is not None and school_class is not None and school_class.section == section


def scope_students(queryset, request, path='school_class__section'):
    """Section filter for hand-written views that query learner-linked rows directly."""
    section = active_section(request)
    if section is None:
        return queryset.none()
    return queryset.filter(**{path: section})
