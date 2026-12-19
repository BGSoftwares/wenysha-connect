import type { Payment } from "@/lib/hooks";
import { formatSchoolDate } from "@/lib/finance";
import type { ReceiptPdfData } from "@/lib/pdfExport";

/** Everything printed on a till receipt, taken from a payment as the server returns it. */
export const receiptFromPayment = (payment: Payment): ReceiptPdfData => ({
  receipt_no: payment.receipt_no,
  invoice_no: payment.invoice_no,
  student_name: payment.student_name,
  student_id: payment.student_id_display,
  class_name: payment.class_name,
  reason: payment.reason ?? (payment.term ? `School fees - ${payment.term}${payment.academic_year ? ` ${payment.academic_year}` : ""}` : undefined),
  amount: payment.amount,
  currency: payment.currency,
  method: payment.method,
  reference: payment.reference,
  date: formatSchoolDate(payment.date),
  recorded_by: payment.recorded_by_name,
});
