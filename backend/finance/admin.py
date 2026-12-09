from django.contrib import admin
from .models import BankDeposit, Expense, FeeStructure, Invoice, Payment, Discount, OnlinePayment


@admin.register(FeeStructure)
class FeeStructureAdmin(admin.ModelAdmin):
    list_display = ('name', 'amount', 'term', 'form', 'category', 'active')


@admin.register(Invoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = ('invoice_no', 'student', 'term', 'amount', 'paid', 'status', 'date')
    list_filter = ('status', 'term')
    readonly_fields = ('invoice_no', 'student', 'term', 'academic_year', 'amount', 'currency', 'paid', 'status', 'date', 'is_void', 'void_reason', 'voided_at', 'voided_by')

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ('receipt_no', 'invoice', 'amount', 'method', 'date', 'status', 'recorded_by')
    readonly_fields = ('receipt_no', 'invoice', 'amount', 'method', 'reference', 'date', 'receipt_file', 'status', 'void_reason', 'voided_at', 'voided_by', 'recorded_by')

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Discount)
class DiscountAdmin(admin.ModelAdmin):
    list_display = ('student', 'discount_type', 'amount', 'status', 'date')


@admin.register(OnlinePayment)
class OnlinePaymentAdmin(admin.ModelAdmin):
    list_display = ('client_reference', 'provider', 'invoice', 'amount', 'currency', 'status', 'created_at')
    list_filter = ('provider', 'status')
    search_fields = ('client_reference', 'provider_reference')


@admin.register(BankDeposit)
class BankDepositAdmin(admin.ModelAdmin):
    list_display = ('bank_txn_id', 'amount', 'currency', 'value_date', 'status', 'invoice', 'source')
    list_filter = ('status', 'source', 'currency')
    search_fields = ('bank_txn_id', 'reference', 'payer_name')


@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ('date', 'category', 'description', 'amount', 'currency', 'recorded_by')
    list_filter = ('category', 'currency')
    search_fields = ('description', 'paid_to', 'reference')
    readonly_fields = ('date', 'category', 'description', 'paid_to', 'amount', 'currency', 'method', 'reference', 'recorded_by', 'created_at', 'is_void', 'void_reason', 'voided_at', 'voided_by')

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
