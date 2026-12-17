import { useState } from "react";
import { Plus, Edit, Trash2, Search, Calendar, BookOpen, Users, CheckCircle, Clock, FileText, LockKeyhole, UnlockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { calculateGrade, getGradingScale } from "@/lib/grading";
import { useExams, useExamSchedules, useExamMarks, useSaveExamMark, useCreateExam, useUpdateExam, useClasses, useSubjects, useStudents, EXAM_REPORT_TYPES, Exam } from "@/lib/hooks";
import { api, getErrorMessage } from "@/lib/api";
import { buildExamName, getExamDisplayName } from "@/lib/examDisplay";
import { useQueryClient } from "@tanstack/react-query";
import ModalShell from "@/components/ui/modal-shell";

import { confirmAction } from "@/lib/confirm";
const ExamManagementSection = () => {
  const [activeTab, setActiveTab] = useState<"exams" | "schedules" | "marks">("exams");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showMarksModal, setShowMarksModal] = useState(false);
  const [selectedExamId, setSelectedExamId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [marksClassId, setMarksClassId] = useState("");
  const [marksSubjectId, setMarksSubjectId] = useState("");
  const [marksDraft, setMarksDraft] = useState<Record<number, string>>({});
  // Papers are marked out of different totals (50, 80, 100…); grades always use the percentage.
  const [marksTotalDraft, setMarksTotalDraft] = useState<string | null>(null);
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [isSavingExam, setIsSavingExam] = useState(false);
  const queryClient = useQueryClient();

  // Logic Hooks
  const { data: exams = [], isLoading: isLoadingExams } = useExams();
  const { data: schedules = [] } = useExamSchedules({ exam: selectedExamId || undefined });
  const { data: classes = [] } = useClasses();
  const { data: subjects = [] } = useSubjects();
  const { data: students = [] } = useStudents();
  const { data: existingMarks = [] } = useExamMarks({ exam: selectedExamId ?? undefined });
  const savedMarksTotal = existingMarks.find(m => m.subject === Number(marksSubjectId) && students.some(student => student.id === m.student && student.school_class === Number(marksClassId)))?.total_marks;
  const marksTotalText = marksTotalDraft ?? String(savedMarksTotal ?? 100);
  const marksTotal = Number(marksTotalText);
  const marksTotalValid = Number.isInteger(marksTotal) && marksTotal >= 1 && marksTotal <= 1000;

  const createExamMutation = useCreateExam();
  const updateExamMutation = useUpdateExam();
  const saveExamMark = useSaveExamMark();

  const selectedExam = exams.find(e => e.id === selectedExamId);
  const openMarks = (examId: number) => { setSelectedExamId(examId); setMarksClassId(""); setMarksSubjectId(""); setMarksDraft({}); setShowMarksModal(true); };

  // Form states
  const [newExam, setNewExam] = useState({
    term: "Term 1",
    year: String(new Date().getFullYear()),
    report_type: "fortnightly_tests" as Exam["report_type"],
    startDate: "",
    endDate: "",
    classes: [] as string[],
    subjects: [] as string[]
  });

  const getStatusBadge = (status: Exam["status"]) => {
    const styles = {
      scheduled: "bg-blue-100 text-blue-700",
      ongoing: "bg-amber-100 text-amber-700",
      completed: "bg-green-100 text-green-700",
      grading: "bg-purple-100 text-purple-700"
    };
    const labels = {
      scheduled: "Scheduled",
      ongoing: "Ongoing",
      completed: "Completed",
      grading: "Grading in Progress"
    };
    return <span className={`text-xs px-2 py-1 rounded-full font-medium ${styles[status]}`}>{labels[status]}</span>;
  };

  const handleCreateExam = async () => {
    try {
      if (!newExam.startDate || !newExam.endDate || newExam.classes.length === 0) {
        toast.error("Please fill all required fields");
        return;
      }
      await createExamMutation.mutateAsync({
        name: buildExamName(newExam.report_type),
        report_type: newExam.report_type,
        term: newExam.term,
        year: newExam.year,
        start_date: newExam.startDate,
        end_date: newExam.endDate,
        classes: newExam.classes.map(id => Number(id)),
        subjects: newExam.subjects.map(id => Number(id))
      });
      toast.success("Exam created successfully");
      setShowCreateModal(false);
      setNewExam({ term: "Term 1", year: String(new Date().getFullYear()), report_type: "fortnightly_tests", startDate: "", endDate: "", classes: [], subjects: [] });
    } catch (error) {
      toast.error("Failed to create exam");
    }
  };

  const handleEditExam = (exam: Exam) => {
    setEditingExam({ ...exam });
  };

  const handleSaveExamEdit = async () => {
    if (!editingExam) return;
    if (!editingExam.name?.trim() || !editingExam.start_date || !editingExam.end_date) {
      toast.error("Please fill in exam name, start date, and end date");
      return;
    }
    setIsSavingExam(true);
    try {
      await api.patch(`/exams/exams/${editingExam.id}/`, {
        name: editingExam.name.trim(),
        report_type: editingExam.report_type,
        term: editingExam.term,
        year: editingExam.year,
        start_date: editingExam.start_date,
        end_date: editingExam.end_date,
        status: editingExam.status,
      });
      await queryClient.invalidateQueries({ queryKey: ["exams"] });
      toast.success("Exam updated successfully");
      setEditingExam(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsSavingExam(false);
    }
  };

  const handlePublishResults = async (exam: Exam) => {
    const resultsPublished = !exam.results_published;
    if (resultsPublished && !(await confirmAction(`Unlock and publish ${getExamDisplayName(exam)} report cards to students?`))) return;
    try {
      await updateExamMutation.mutateAsync({
        id: exam.id,
        data: {
          results_published: resultsPublished,
          ...(resultsPublished ? { status: "completed" as const } : {}),
        },
      });
      toast.success(resultsPublished ? "Report cards unlocked for students" : "Report cards locked from students");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleDeleteExam = async (exam: Exam) => {
    if (!(await confirmAction(`Delete “${getExamDisplayName(exam)}” and its schedules and marks?`))) return;
    try { await api.delete(`/exams/exams/${exam.id}/`); await queryClient.invalidateQueries({ queryKey: ["exams"] }); toast.success("Exam deleted"); }
    catch (error) { toast.error(getErrorMessage(error)); }
  };

  const handleSaveMarks = async () => {
    if (!selectedExam || !marksClassId || !marksSubjectId) { toast.error("Select a class and subject first"); return; }
    const classStudents = students.filter(s => s.school_class === Number(marksClassId) && s.status === "Active");
    // A draft of "ABS" means the learner did not sit the paper.
    const entryFor = (studentId: number) => {
      const saved = existingMarks.find(m => m.student === studentId && m.subject === Number(marksSubjectId));
      return marksDraft[studentId] ?? (saved ? (saved.absent ? "ABS" : String(saved.scored)) : "");
    };
    const pending = classStudents.filter(s => entryFor(s.id) !== "");
    if (!pending.length) { toast.error("Enter at least one student score"); return; }
    if (!marksTotalValid) { toast.error("Marks out of must be a whole number between 1 and 1000"); return; }
    const total = marksTotal;
    const invalid = pending.find(s => { const v = entryFor(s.id); if (v === "ABS") return false; const score = Number(v); return !Number.isFinite(score) || score < 0 || score > total || Math.round(score * 100) !== score * 100; });
    if (invalid) { toast.error(`Enter a score from 0 to ${total} (up to 2 decimal places) for ${invalid.name}`); return; }
    try {
      await Promise.all(pending.map(s => {
        const v = entryFor(s.id);
        return saveExamMark.mutateAsync({ exam: selectedExam.id, student: s.id, subject: Number(marksSubjectId), total_marks: total, scored: v === "ABS" ? 0 : Number(v), absent: v === "ABS" });
      }));
      toast.success(`Saved marks for ${pending.length} student(s)`); setShowMarksModal(false); setMarksDraft({}); setMarksTotalDraft(null);
    } catch (error) { toast.error(getErrorMessage(error)); }
  };

  const toggleClass = (cls: string) => {
    setNewExam(prev => ({
      ...prev,
      classes: prev.classes.includes(cls)
        ? prev.classes.filter(c => c !== cls)
        : [...prev.classes, cls]
    }));
  };

  const toggleSubject = (subj: string) => {
    setNewExam(prev => ({
      ...prev,
      subjects: prev.subjects.includes(subj)
        ? prev.subjects.filter(s => s !== subj)
        : [...prev.subjects, subj]
    }));
  };

  const filteredExams = (exams || []).filter(exam =>
    getExamDisplayName(exam).toLowerCase().includes(searchTerm.toLowerCase()) ||
    exam.term.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-xl font-bold text-foreground">Exam Management</h2>
          <p className="text-muted-foreground text-sm">Create exams, assign to classes, and manage marks entry</p>
        </div>
        <Button onClick={() => setShowCreateModal(true)} variant="gold">
          <Plus className="h-4 w-4 mr-2" />
          Create Exam
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-card rounded-xl border border-border p-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
              <Calendar className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{exams.length}</p>
              <p className="text-xs text-muted-foreground">Total Exams</p>
            </div>
          </div>
        </div>
        <div className="bg-card rounded-xl border border-border p-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-amber-100 flex items-center justify-center">
              <Clock className="h-5 w-5 text-amber-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{exams.filter(e => e.status === "scheduled").length}</p>
              <p className="text-xs text-muted-foreground">Scheduled</p>
            </div>
          </div>
        </div>
        <div className="bg-card rounded-xl border border-border p-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-green-100 flex items-center justify-center">
              <CheckCircle className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{exams.filter(e => e.status === "completed").length}</p>
              <p className="text-xs text-muted-foreground">Completed</p>
            </div>
          </div>
        </div>
        <div className="bg-card rounded-xl border border-border p-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-purple-100 flex items-center justify-center">
              <FileText className="h-5 w-5 text-purple-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{exams.filter(e => e.status === "grading").length}</p>
              <p className="text-xs text-muted-foreground">Pending Marks</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <div className="flex gap-6">
          {[
            { id: "exams", label: "All Exams", icon: Calendar },
            { id: "schedules", label: "Exam Schedule", icon: Clock },
            { id: "marks", label: "Marks Entry", icon: FileText }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 pb-3 px-1 text-sm font-medium border-b-2 transition-colors ${activeTab === tab.id
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search exams..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-2 rounded-lg border border-border bg-background text-foreground"
        />
      </div>

      {/* Exams List */}
      {activeTab === "exams" && (
        <div className="grid gap-4">
          {filteredExams.map((exam) => (
            <div key={exam.id} className="bg-card rounded-xl border border-border p-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <BookOpen className="h-6 w-6 text-primary" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold text-foreground">{getExamDisplayName(exam)}</h3>
                      {getStatusBadge(exam.status)}
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${exam.results_published ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>
                        {exam.results_published ? "Unlocked" : "Locked"}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">{exam.term} {exam.year}</p>
                    <p className="text-xs font-medium text-primary mt-1">{EXAM_REPORT_TYPES.find(type => type.value === exam.report_type)?.label ?? "Report card"}</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      <Calendar className="inline h-3 w-3 mr-1" />
                      {new Date(exam.start_date).toLocaleDateString()} - {new Date(exam.end_date).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 md:gap-6">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Classes</p>
                    <div className="flex flex-wrap gap-1">
                      {exam.classes.slice(0, 3).map((cls, i) => (
                        <span key={i} className="text-xs px-2 py-0.5 rounded bg-secondary text-foreground">{cls}</span>
                      ))}
                      {exam.classes.length > 3 && (
                        <span className="text-xs px-2 py-0.5 rounded bg-secondary text-foreground">+{exam.classes.length - 3}</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Subjects</p>
                    <p className="text-sm font-medium text-foreground">{exam.subjects.length} subjects</p>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant={exam.results_published ? "outline" : "gold"}
                      size="sm"
                      onClick={() => void handlePublishResults(exam)}
                      disabled={updateExamMutation.isPending}
                    >
                      {exam.results_published
                        ? <LockKeyhole className="h-4 w-4 mr-1" />
                        : <UnlockKeyhole className="h-4 w-4 mr-1" />}
                      {exam.results_published ? "Lock Report Cards" : "Unlock & Publish"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openMarks(exam.id)}
                    >
                      <FileText className="h-4 w-4 mr-1" />
                      Marks
                    </Button>
                    <Button variant="outline" size="sm" aria-label={`Edit ${getExamDisplayName(exam)}`} onClick={() => handleEditExam(exam)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="sm" aria-label={`Delete ${getExamDisplayName(exam)}`} onClick={() => void handleDeleteExam(exam)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
          {filteredExams.length === 0 && (
            <div className="bg-card rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">
              No exams found.
            </div>
          )}
        </div>
      )}

      {/* Schedules Tab */}
      {activeTab === "schedules" && (
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          <table className="w-full">
            <thead className="bg-secondary/50">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium text-foreground">Subject</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-foreground">Class</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-foreground">Date</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-foreground">Time</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-foreground">Venue</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-foreground">Invigilator</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {schedules.map((schedule) => (
                <tr key={schedule.id} className="hover:bg-secondary/30">
                  <td className="px-4 py-3 text-sm font-medium text-foreground">{schedule.subject_name}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{schedule.class_name}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{new Date(schedule.date).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{schedule.start_time} - {schedule.end_time}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{schedule.venue}</td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">{schedule.invigilator}</td>
                </tr>
              ))}
              {schedules.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground italic">
                    No examination schedules configured yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Marks Entry Tab */}
      {activeTab === "marks" && (
        <div className="bg-card rounded-xl border border-border p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-semibold text-foreground">Select Exam for Marks Entry</h3>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {exams.filter(e => e.status === "completed" || e.status === "grading").map((exam) => (
              <button
                key={exam.id}
                onClick={() => openMarks(exam.id)}
                className="p-4 rounded-lg border border-border hover:border-primary bg-background text-left transition-colors"
              >
                <h4 className="font-medium text-foreground mb-1">{getExamDisplayName(exam)}</h4>
                <p className="text-sm text-muted-foreground">{exam.term} {exam.year}</p>
                <div className="mt-2 flex items-center gap-2">
                  <Users className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">{exam.classes?.length || 0} classes</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Create Exam Modal */}
      {showCreateModal && (
        <ModalShell onClose={() => setShowCreateModal(false)} overlayClassName="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" className="bg-card rounded-xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <h3 className="font-heading text-xl font-bold text-foreground mb-6">Create New Exam</h3>

            <div className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Term *</label>
                  <select
                    value={newExam.term}
                    onChange={(e) => setNewExam(prev => ({ ...prev, term: e.target.value }))}
                    className="w-full px-4 py-2 rounded-lg border border-border bg-background text-foreground"
                  >
                    <option>Term 1</option>
                    <option>Term 2</option>
                    <option>Term 3</option>
                  </select>
                </div>
                <p className="text-sm text-muted-foreground">
                  Exam name: <span className="font-medium text-foreground">{buildExamName(newExam.report_type)}</span>
                </p>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Year *</label>
                  <select
                    value={newExam.year}
                    onChange={(e) => setNewExam(prev => ({ ...prev, year: e.target.value }))}
                    className="w-full px-4 py-2 rounded-lg border border-border bg-background text-foreground"
                  >
                    <option>2024</option>
                    <option>2025</option>
                    <option>2026</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Report card type *</label>
                <select
                  value={newExam.report_type}
                  onChange={(e) => setNewExam(prev => ({ ...prev, report_type: e.target.value as Exam["report_type"] }))}
                  className="w-full px-4 py-2 rounded-lg border border-border bg-background text-foreground"
                >
                  {EXAM_REPORT_TYPES.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
                </select>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">Start Date *</label>
                  <input
                    type="date"
                    value={newExam.startDate}
                    onChange={(e) => setNewExam(prev => ({ ...prev, startDate: e.target.value }))}
                    className="w-full px-4 py-2 rounded-lg border border-border bg-background text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-foreground mb-1">End Date *</label>
                  <input
                    type="date"
                    value={newExam.endDate}
                    onChange={(e) => setNewExam(prev => ({ ...prev, endDate: e.target.value }))}
                    className="w-full px-4 py-2 rounded-lg border border-border bg-background text-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Assign Classes *</label>
                <div className="flex flex-wrap gap-2">
                  {classes.map((cls) => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => toggleClass(String(cls.id))}
                      className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${newExam.classes.includes(String(cls.id))
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-foreground hover:bg-secondary/80"
                        }`}
                    >
                      {cls.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Select Subjects</label>
                <div className="flex flex-wrap gap-2">
                  {subjects.map((subj) => (
                    <button
                      key={subj.id}
                      type="button"
                      onClick={() => toggleSubject(String(subj.id))}
                      className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${newExam.subjects.includes(String(subj.id))
                        ? "bg-accent text-accent-foreground"
                        : "bg-secondary text-foreground hover:bg-secondary/80"
                        }`}
                    >
                      {subj.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <Button variant="outline" onClick={() => setShowCreateModal(false)} className="flex-1">Cancel</Button>
              <Button variant="gold" onClick={handleCreateExam} className="flex-1">Create Exam</Button>
            </div>
          </ModalShell>
      )}

      {/* Marks Entry Modal */}
      {showMarksModal && selectedExam && (
        <ModalShell onClose={() => setShowMarksModal(false)} overlayClassName="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" className="bg-card rounded-xl p-6 max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <h3 className="font-heading text-xl font-bold text-foreground mb-2">Enter Marks</h3>
            <p className="text-sm text-muted-foreground mb-6">{getExamDisplayName(selectedExam)}</p>

            <div className="flex gap-4 mb-6">
              <select value={marksClassId} onChange={e => { setMarksClassId(e.target.value); setMarksTotalDraft(null); }} className="px-4 py-2 rounded-lg border border-border bg-background text-foreground">
                <option value="">Select Class</option>
                {classes.filter(c => selectedExam?.classes.includes(c.id)).map(cls => <option key={cls.id} value={cls.id}>{cls.name}</option>)}
              </select>
              <select value={marksSubjectId} onChange={e => { setMarksSubjectId(e.target.value); setMarksTotalDraft(null); }} className="px-4 py-2 rounded-lg border border-border bg-background text-foreground">
                <option value="">Select Subject</option>
                {subjects.filter(s => selectedExam?.subjects.includes(s.id)).map(subj => <option key={subj.id} value={subj.id}>{subj.name}</option>)}
              </select>
              <label className="flex items-center gap-2 text-sm text-foreground">
                <span className="font-medium">Marks out of</span>
                <input aria-label="Marks out of" type="number" min={1} max={1000} step={1} inputMode="numeric" value={marksTotalText} onChange={e => setMarksTotalDraft(e.target.value)} aria-invalid={!marksTotalValid} className="w-20 rounded-md border border-border bg-background px-2 py-2 text-center aria-[invalid=true]:border-red-500" />
              </label>
            </div>

            {/* Grading Scale Reference */}
            <div className="bg-secondary/30 rounded-xl p-4 mb-6">
              <h4 className="font-semibold text-foreground text-sm mb-3">Grading Scale Reference</h4>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
                {getGradingScale().map((item) => {
                  const gradeInfo = calculateGrade(parseInt(item.range.split(' ')[0]) + 1);
                  return (
                    <div key={item.grade} className={`p-2 rounded-lg text-center ${gradeInfo.bgColor}`}>
                      <span className={`font-bold text-lg ${gradeInfo.color}`}>{item.grade}</span>
                      <p className="text-xs text-muted-foreground">{item.range}%</p>
                      <p className="text-xs font-medium text-foreground">{item.meaning}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mb-6 overflow-x-auto rounded-xl border">
              {!marksClassId || !marksSubjectId ? <p className="p-6 text-center text-sm text-muted-foreground">Select a class and subject to load its students and saved scores.</p> : <table className="w-full"><thead className="bg-secondary/50"><tr><th className="p-3 text-left text-sm">Student</th><th className="p-3 text-left text-sm">Student ID</th><th className="p-3 text-left text-sm">Score (out of {marksTotalValid ? marksTotal : "?"})</th><th className="p-3 text-left text-sm">Absent</th></tr></thead><tbody>{students.filter(s => s.school_class === Number(marksClassId) && s.status === "Active").map(student => { const saved = existingMarks.find(m => m.student === student.id && m.subject === Number(marksSubjectId)); const value = marksDraft[student.id] ?? (saved ? (saved.absent ? "ABS" : String(saved.scored)) : ""); const isAbsent = value === "ABS"; const grade = value === "" || isAbsent || !marksTotalValid ? null : calculateGrade((Number(value) / marksTotal) * 100); return <tr key={student.id} className="border-t"><td className="p-3 font-medium">{student.name}</td><td className="p-3 text-sm text-muted-foreground">{student.student_id}</td><td className="p-3"><div className="flex items-center gap-2"><input type="number" min="0" max={marksTotalValid ? marksTotal : undefined} step="0.01" disabled={isAbsent} className="w-28 rounded-md border bg-background px-3 py-2 disabled:opacity-50" value={isAbsent ? "" : value} onChange={e => setMarksDraft({ ...marksDraft, [student.id]: e.target.value })}/>{grade&&<span className={`text-sm font-semibold ${grade.color}`}>{grade.grade}</span>}{isAbsent&&<span className="text-sm font-semibold text-muted-foreground">ABS</span>}</div></td><td className="p-3"><input type="checkbox" aria-label={`${student.name} was absent`} className="h-4 w-4" checked={isAbsent} onChange={e => setMarksDraft({ ...marksDraft, [student.id]: e.target.checked ? "ABS" : "" })}/></td></tr>; })}</tbody></table>}
            </div>

            <div className="flex gap-3">
              <Button variant="outline" onClick={() => setShowMarksModal(false)} className="flex-1">Cancel</Button>
              <Button variant="gold" disabled={!marksClassId || !marksSubjectId || saveExamMark.isPending} onClick={() => void handleSaveMarks()} className="flex-1">{saveExamMark.isPending ? "Saving…" : "Save Marks"}</Button>
            </div>
          </ModalShell>
      )}

      {/* Edit Exam Modal */}
      {editingExam && (
        <ModalShell onClose={() => setEditingExam(null)} overlayClassName="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-300" className="bg-card rounded-2xl p-6 max-w-lg w-full shadow-2xl border border-border animate-in zoom-in-95 duration-300">
            <div className="flex justify-between items-center mb-5">
              <h3 className="font-heading text-xl font-bold text-foreground">Edit Examination</h3>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1 block mb-1">Exam Name</label>
                <input
                  type="text"
                  className="w-full p-2.5 bg-background border border-border rounded-xl text-foreground text-sm outline-none focus:ring-2 focus:ring-primary/20"
                  value={editingExam.name}
                  onChange={e => setEditingExam({ ...editingExam, name: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground ml-1 block mb-1">Term</label>
                  <select
                    className="w-full p-2.5 bg-background border border-border rounded-xl text-foreground text-sm outline-none focus:ring-2 focus:ring-primary/20"
                    value={editingExam.term}
                    onChange={e => setEditingExam({ ...editingExam, term: e.target.value })}
                  >
                    <option value="Term 1">Term 1</option>
                    <option value="Term 2">Term 2</option>
                    <option value="Term 3">Term 3</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground ml-1 block mb-1">Academic Year</label>
                  <input
                    type="text"
                    className="w-full p-2.5 bg-background border border-border rounded-xl text-foreground text-sm outline-none focus:ring-2 focus:ring-primary/20"
                    value={editingExam.year}
                    onChange={e => setEditingExam({ ...editingExam, year: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1 block mb-1">Report Card Type</label>
                <select
                  className="w-full p-2.5 bg-background border border-border rounded-xl text-foreground text-sm outline-none focus:ring-2 focus:ring-primary/20"
                  value={editingExam.report_type}
                  onChange={e => setEditingExam({ ...editingExam, report_type: e.target.value as Exam["report_type"] })}
                >
                  {EXAM_REPORT_TYPES.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground ml-1 block mb-1">Start Date</label>
                  <input
                    type="date"
                    className="w-full p-2.5 bg-background border border-border rounded-xl text-foreground text-sm outline-none focus:ring-2 focus:ring-primary/20"
                    value={editingExam.start_date}
                    onChange={e => setEditingExam({ ...editingExam, start_date: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-muted-foreground ml-1 block mb-1">End Date</label>
                  <input
                    type="date"
                    className="w-full p-2.5 bg-background border border-border rounded-xl text-foreground text-sm outline-none focus:ring-2 focus:ring-primary/20"
                    value={editingExam.end_date}
                    onChange={e => setEditingExam({ ...editingExam, end_date: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1 block mb-1">Status</label>
                <select
                  className="w-full p-2.5 bg-background border border-border rounded-xl text-foreground text-sm outline-none focus:ring-2 focus:ring-primary/20"
                  value={editingExam.status}
                  onChange={e => setEditingExam({ ...editingExam, status: e.target.value as Exam["status"] })}
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="ongoing">Ongoing</option>
                  <option value="grading">Grading in Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              <div className="flex gap-3 pt-3">
                <Button variant="outline" onClick={() => setEditingExam(null)} className="flex-1 rounded-xl">Cancel</Button>
                <Button variant="gold" disabled={isSavingExam} onClick={handleSaveExamEdit} className="flex-1 rounded-xl font-bold">
                  {isSavingExam ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </div>
          </ModalShell>
      )}
    </div>
  );
};

export default ExamManagementSection;
