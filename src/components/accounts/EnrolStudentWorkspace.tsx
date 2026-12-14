import { useState } from "react";
import { useStudents } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import EnrolStudentSection from "./EnrolStudentSection";
import EnrolledStudentsSection from "./EnrolledStudentsSection";

type Tab = "enrol" | "enrolled";

/** Enrol Student page: add a learner, or look up everyone already enrolled. */
const EnrolStudentWorkspace = () => {
  const { data: students = [] } = useStudents();
  const [tab, setTab] = useState<Tab>("enrol");
  const tabs: Array<{ id: Tab; label: string }> = [
    { id: "enrol", label: "Enrol a student" },
    { id: "enrolled", label: `Enrolled students (${students.length})` },
  ];
  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Enrol Student" className="flex flex-wrap gap-2">
        {tabs.map((item) => (
          <button key={item.id} type="button" role="tab" id={`enrol-tab-${item.id}`} aria-selected={tab === item.id} aria-controls="enrol-panel" onClick={() => setTab(item.id)}
            className={cn("h-11 rounded-full border px-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", tab === item.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted/50")}>{item.label}</button>
        ))}
      </div>
      <div role="tabpanel" id="enrol-panel" aria-labelledby={`enrol-tab-${tab}`}>
        {tab === "enrol" ? <EnrolStudentSection /> : <EnrolledStudentsSection />}
      </div>
    </div>
  );
};

export default EnrolStudentWorkspace;
