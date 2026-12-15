import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import PaymentHistory from "./PaymentHistory";

interface Props {
  student: { id: number; name: string } | null;
  onClose: () => void;
}

/** Staff view of one learner's payment history, opened from a learner row. */
const StudentPaymentsDialog = ({ student, onClose }: Props) => (
  <Dialog open={Boolean(student)} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Payments by {student?.name}</DialogTitle>
        <DialogDescription>Every payment on this learner's account. The learner and their parents see the same list.</DialogDescription>
      </DialogHeader>
      {student && <PaymentHistory studentId={student.id} who={student.name} />}
    </DialogContent>
  </Dialog>
);

export default StudentPaymentsDialog;
