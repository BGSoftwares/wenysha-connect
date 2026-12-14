import type { Student } from "@/lib/hooks";

export type DirectoryGap = "all" | "no-address" | "no-kin" | "no-kin-phone";

type DirectoryStudent = Pick<Student, "name" | "student_id" | "class_name" | "school_class" | "address" | "next_of_kin">;

const blank = (value: string | null | undefined) => !value || !value.trim();

/** Details the office still has to collect for a learner. */
export function detailGaps(student: Pick<Student, "address" | "next_of_kin">): Exclude<DirectoryGap, "all">[] {
  const kin = student.next_of_kin ?? [];
  const gaps: Exclude<DirectoryGap, "all">[] = [];
  if (blank(student.address)) gaps.push("no-address");
  if (kin.length === 0) gaps.push("no-kin");
  else if (!kin.some((person) => !blank(person.phone))) gaps.push("no-kin-phone");
  return gaps;
}

/** Search across the learner, their class, home address and every next of kin (name, phone, email, address). */
export function filterDirectory<T extends DirectoryStudent>(students: T[], query: string, classId: string, gap: DirectoryGap): T[] {
  const q = query.trim().toLowerCase();
  return students.filter((student) => {
    if (classId !== "all" && String(student.school_class) !== classId) return false;
    if (gap !== "all" && !detailGaps(student).includes(gap)) return false;
    if (!q) return true;
    const kin = (student.next_of_kin ?? []).map((person) => `${person.name} ${person.phone ?? ""} ${person.email ?? ""} ${person.address ?? ""}`).join(" ");
    return `${student.name} ${student.student_id} ${student.class_name ?? ""} ${student.address ?? ""} ${kin}`.toLowerCase().includes(q);
  });
}
