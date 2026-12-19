import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmAction } from "@/lib/confirm";
import PaymentsSection from "./PaymentsSection";

const mocks = vi.hoisted(() => ({
  createPayment: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@/lib/hooks", () => ({
  usePayments: () => ({ data: [], isLoading: false }),
  useStudents: () => ({ data: [], isLoading: false }),
  useCreateOtherPayment: () => ({ mutateAsync: vi.fn(), isPending: false }),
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
      is_void: false,
    }],
  }),
  useCreatePayment: () => ({ mutateAsync: mocks.createPayment, isPending: false }),
  useVoidPayment: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/lib/api", () => ({
  downloadAuthenticatedFile: vi.fn(),
  getErrorMessage: (error: { detail?: string }) => error.detail || "Something went wrong.",
}));

vi.mock("@/lib/pdfExport", () => ({ exportReceiptPdf: vi.fn() }));
vi.mock("@/lib/confirm", () => ({ confirmAction: vi.fn().mockResolvedValue(true) }));
vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}));

describe("PaymentsSection record payment flow", () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: vi.fn(),
    });
    mocks.createPayment.mockResolvedValue({ receipt_no: "AGC-RCT-2026-000001", invoice_no: "INV-TEST" });
  });

  const pickLearner = async () => {
    fireEvent.change(await screen.findByLabelText("Search learner"), { target: { value: "test" } });
    fireEvent.click(await screen.findByRole("button", { name: /Test Student/ }));
  };

  it("posts the payment and attached source proof as one accounting entry, then shows the receipt", async () => {
    render(<PaymentsSection activeSubNav="payments" />);

    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));
    await screen.findByRole("dialog");
    await pickLearner();
    // One open invoice: it is chosen for the officer and the full balance is pre-filled.
    expect(screen.getByRole("radio", { name: /Term 1/ }).getAttribute("aria-checked")).toBe("true");
    expect((screen.getByRole("spinbutton") as HTMLInputElement).value).toBe("200.00");
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "100.00" } });
    expect(screen.getByTestId("payment-summary").textContent).toContain("Balance after payment");
    const sourceProof = new File(["receipt"], "receipt.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText(/Attach source proof/), {
      target: { files: [sourceProof] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Post Payment" }));

    await waitFor(() => {
      expect(mocks.createPayment).toHaveBeenCalledWith(expect.objectContaining({
        invoice: 1,
        amount: 100,
        method: "Cash",
        receipt_file: sourceProof,
      }));
      expect(mocks.toastSuccess).toHaveBeenCalledWith("Receipt AGC-RCT-2026-000001 recorded for invoice INV-TEST");
    });
    expect((await screen.findByTestId("payment-receipt")).textContent).toContain("AGC-RCT-2026-000001");
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it("opens the form straight away from the sidebar's Record Payment entry", async () => {
    render(<PaymentsSection activeSubNav="record-payment" />);
    await screen.findByRole("dialog");
    expect(screen.getByLabelText("Search learner")).toBeTruthy();
  });

  it("does not offer a payment until a learner and invoice are chosen, and fills the full balance on request", async () => {
    render(<PaymentsSection activeSubNav="payments" />);
    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));
    await screen.findByRole("dialog");
    expect((screen.getByRole("button", { name: "Post Payment" }) as HTMLButtonElement).disabled).toBe(true);
    await pickLearner();
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: /Pay full balance/ }));
    expect((screen.getByRole("spinbutton") as HTMLInputElement).value).toBe("200.00");
  });

  it("requires a transaction reference for bank transfers and keeps the form open", async () => {
    render(<PaymentsSection activeSubNav="payments" />);
    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));
    await screen.findByRole("dialog");
    await pickLearner();
    fireEvent.click(screen.getByRole("radio", { name: "Bank Transfer" }));
    fireEvent.click(screen.getByRole("button", { name: "Post Payment" }));
    expect(await screen.findByText("Enter the transaction reference for this payment method")).toBeTruthy();
    expect(mocks.createPayment).not.toHaveBeenCalled();
  });

  it("asks about an excess inside the form, then records it as credit for the next term", async () => {
    render(<PaymentsSection activeSubNav="payments" />);
    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));
    await screen.findByRole("dialog");
    await pickLearner();
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "250" } });
    fireEvent.click(screen.getByRole("button", { name: "Post Payment" }));

    // Nothing is sent yet: the confirmation is part of this dialog, not a second pop-up on top of it.
    const panel = await screen.findByTestId("excess-confirm");
    expect(mocks.createPayment).not.toHaveBeenCalled();
    expect(confirmAction).not.toHaveBeenCalled();
    expect(panel.textContent).toContain("50.00");

    fireEvent.click(screen.getByRole("button", { name: "Change the amount" }));
    expect(screen.queryByTestId("excess-confirm")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Post Payment" }));
    fireEvent.click(await screen.findByRole("button", { name: "Record payment and keep credit" }));

    await waitFor(() => expect(mocks.createPayment).toHaveBeenCalledWith(expect.objectContaining({ invoice: 1, amount: 250 })));
    expect((await screen.findByTestId("credit-kept")).textContent).toContain("50.00");
  });
});
