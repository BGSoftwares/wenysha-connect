"""Concurrency-safe yearly serial numbers for financial documents."""
from django.db import transaction
from django.utils import timezone

from .models import FinanceSequence


@transaction.atomic
def next_finance_number(kind: str, prefix: str) -> str:
    year = timezone.localdate().year
    sequence, _ = FinanceSequence.objects.get_or_create(kind=kind, year=year)
    sequence = FinanceSequence.objects.select_for_update().get(pk=sequence.pk)
    value = sequence.next_value
    candidate = f'{prefix}-{year}-{value:06d}'
    # Existing manually numbered records predate this counter. Skip any number
    # already present so enabling automatic numbering cannot collide with them.
    from .models import Invoice, Payment
    model, field = {
        'invoice': (Invoice, 'invoice_no'),
        'receipt': (Payment, 'receipt_no'),
        'payment-reference': (Payment, 'reference'),
    }.get(kind, (None, None))
    while model is not None and model.objects.filter(**{field: candidate}).exists():
        value += 1
        candidate = f'{prefix}-{year}-{value:06d}'
    sequence.next_value = value + 1
    sequence.save(update_fields=['next_value'])
    return candidate
