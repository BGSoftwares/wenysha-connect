import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PaymentsSection from "./PaymentsSection";

const mocks = vi.hoisted(() => ({
  createPayment: vi.fn(),
  postForm: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@/lib/hooks", () => ({
  usePayments: () => ({ data: [], isLoading: false }),
  useInvoices: () => ({
    data: [{
      id: 1,
      invoice_no: "INV-TEST",
      student: 2,
      student_name: "Test Student",
      class_name: "Form 1",
      term: "Term 1",
      amount: "200.00",
      currency: "USD",
      paid: "0.00",
      status: "unpaid",
      date: "2026-12-09",
    }],
  }),
  useCreatePayment: () => ({ mutateAsync: mocks.createPayment, isPending: false }),
}));

vi.mock("@/lib/api", () => ({
  api: { postForm: mocks.postForm },
  getErrorMessage: (error: { detail?: string }) => error.detail || "Something went wrong.",
}));

vi.mock("@/lib/pdfExport", () => ({ exportReceiptPdf: vi.fn() }));
vi.mock("@/lib/confirm", () => ({ confirmAction: vi.fn().mockResolvedValue(true) }));
vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}));

describe("PaymentsSection record payment flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: vi.fn(),
    });
    mocks.postForm.mockRejectedValue({ detail: "The receipt file was rejected." });
  });

  it("does not post the payment when the selected receipt fails to upload", async () => {
    render(<PaymentsSection activeSubNav="payments" />);

    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getAllByRole("combobox")[0]);
    fireEvent.click(await screen.findByRole("option", { name: /INV-TEST/ }));
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "100.00" } });
    fireEvent.change(screen.getByLabelText(/Attach Receipt Slip/), {
      target: { files: [new File(["receipt"], "receipt.pdf", { type: "application/pdf" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Post Payment" }));

    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledWith(
        expect.stringContaining("Payment was not recorded because the receipt could not be uploaded"),
      );
    });
    expect(mocks.createPayment).not.toHaveBeenCalled();
  });
});
