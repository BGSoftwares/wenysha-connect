import { useMemo, useState } from "react";
import { Link2, Loader2, MapPin, Phone, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getErrorMessage } from "@/lib/api";
import { useClasses, useStudents } from "@/lib/hooks";
import { detailGaps, filterDirectory, type DirectoryGap } from "@/lib/studentDirectory";
import { groupByClass } from "@/lib/studentFinance";
import { cn } from "@/lib/utils";

const selectClass = "h-11 rounded-md border border-input bg-background px-3 text-sm";
const GAPS: Array<{ id: DirectoryGap; label: string }> = [
  { id: "all", label: "Everyone" },
  { id: "no-address", label: "No home address" },
  { id: "no-kin", label: "No next of kin" },
  { id: "no-kin-phone", label: "No kin phone" },
];

/** Every enrolled learner with class, home address and next of kin. Same records the administrator's directory and the class teacher's register show. */
const EnrolledStudentsSection = () => {
  const { data: students = [], isLoading, error } = useStudents();
  const { data: classes = [] } = useClasses();
  const [query, setQuery] = useState("");
  const [classId, setClassId] = useState("all");
  const [gap, setGap] = useState<DirectoryGap>("all");

  const visible = useMemo(() => filterDirectory(students, query, classId, gap), [students, query, classId, gap]);
  const groups = useMemo(() => groupByClass(visible), [visible]);
  const incomplete = useMemo(() => students.filter((s) => detailGaps(s).length > 0).length, [students]);

  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading learners" /></div>;
  if (error) return <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">The enrolled learners could not be loaded. {getErrorMessage(error)}</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search enrolled learners" placeholder="Search learner, admission no., parent, phone or address" value={query} onChange={(e) => setQuery(e.target.value)} className="h-11 pl-9" />
        </div>
        <select aria-label="Filter by class" value={classId} onChange={(e) => setClassId(e.target.value)} className={selectClass}>
          <option value="all">All classes</option>
          {classes.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
        </select>
        <div role="group" aria-label="Missing details" className="flex flex-wrap gap-2">
          {GAPS.map((item) => (
            <button key={item.id} type="button" aria-pressed={gap === item.id} onClick={() => setGap(item.id)}
              className={cn("h-10 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", gap === item.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted/50")}>{item.label}</button>
          ))}
        </div>
        <p className="w-full text-sm text-muted-foreground">
          {students.length} enrolled in {new Set(students.map((s) => s.class_name || "No class")).size} class{new Set(students.map((s) => s.class_name || "No class")).size === 1 ? "" : "es"} · {incomplete ? `${incomplete} with details still to collect` : "every learner has an address and a parent number"}.
          {" "}These are the same records the administrator and class teachers see: when a teacher or the administrator updates an address or guardian, it shows here too.
        </p>
      </div>

      {groups.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">{students.length === 0 ? "No learners have been enrolled yet. Use Enrol a student to add the first one." : "No learner matches this search."}</p>
      ) : groups.map((group) => (
        <details key={group.className} open className="overflow-hidden rounded-2xl border bg-card">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 bg-muted/40 px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="font-heading text-lg font-black">{group.className} <span className="text-sm font-medium text-muted-foreground">· {group.students.length} learner{group.students.length === 1 ? "" : "s"}</span></span>
          </summary>
          <div className="overflow-x-auto">
            <Table className="min-w-[860px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Learner</TableHead>
                  <TableHead>Home address</TableHead>
                  <TableHead>Next of kin</TableHead>
                  <TableHead>Portal account</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {group.students.map((student) => {
                  const kin = student.next_of_kin ?? [];
                  return (
                    <TableRow key={student.id} className="align-top">
                      <TableCell>
                        <p className="font-medium">{student.name}</p>
                        <p className="text-xs text-muted-foreground">{student.student_id}{student.gender ? ` · ${student.gender}` : ""}{student.status === "Inactive" ? " · Inactive" : ""}</p>
                      </TableCell>
                      <TableCell className="max-w-[220px]">
                        {student.address?.trim()
                          ? <p className="flex items-start gap-1 text-sm"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />{student.address}</p>
                          : <span className="text-sm text-amber-700">No address on file</span>}
                      </TableCell>
                      <TableCell>
                        {kin.length === 0 ? <span className="text-sm text-amber-700">No next of kin on file</span> : (
                          <ul className="space-y-2">
                            {kin.map((person) => (
                              <li key={person.id} className="text-sm">
                                <p className="font-medium">{person.name}{person.relationship ? <span className="text-xs font-normal text-muted-foreground"> ({person.relationship})</span> : null}</p>
                                {person.phone ? <a href={`tel:${person.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Phone className="h-3.5 w-3.5" />{person.phone}</a> : <span className="text-xs text-amber-700">No phone number</span>}
                                {person.email ? <p className="text-xs text-muted-foreground">{person.email}</p> : null}
                                {person.address ? <p className="text-xs text-muted-foreground">{person.address}</p> : null}
                              </li>
                            ))}
                          </ul>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {student.account_email || student.account_username
                          ? <span className="inline-flex items-center gap-1 text-emerald-700"><Link2 className="h-3.5 w-3.5" />{student.account_email || student.account_username}</span>
                          : <span className="text-muted-foreground">No account linked</span>}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </details>
      ))}
    </div>
  );
};

export default EnrolledStudentsSection;
