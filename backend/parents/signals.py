from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from .models import StudentParent


@receiver([post_save, post_delete], sender=StudentParent)
def match_parent_account_to_children(sender, instance, **kwargs):
    """A parent's login opens every section their children are in (both, if they have a child in each)."""
    from core.models import UserProfile

    parent = instance.parent
    if not parent.user_id:
        return
    sections = set(
        StudentParent.objects.filter(parent=parent).values_list('student__school_class__section', flat=True)
    )
    if not sections:
        return
    UserProfile.objects.filter(user_id=parent.user_id).update(
        secondary_access='secondary' in sections, primary_access='primary' in sections,
    )
