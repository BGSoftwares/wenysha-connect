import { WelcomeBanner } from "@/components/dashboard/DashboardExtras";
import AdminDashboardCharts from "@/components/admin/AdminDashboardCharts";
import { useEffect, useState } from "react";
import { useScrollToTopOnChange } from "@/hooks/useScrollToTopOnChange";
import { useStudents, useTeachers, useClasses, useSubjects, useCreateStudent, useCreateTeacher, useCreateClass, useCreateSubject, useAllocations, useUpdateStudent, useDeleteStudent, type Student, type Teacher, type SchoolClass, type Subject } from "@/lib/hooks";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";

// Layout & Core
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminHeader from "@/components/admin/AdminHeader";

// Modular Sections
import DashboardOverview from "@/components/admin/DashboardOverview";
import BackupSection from "@/components/admin/BackupSection";
import StudentsSection from "@/components/admin/StudentsSection";
import TeachersSection from "@/components/admin/TeachersSection";
import ClassesSection from "@/components/admin/ClassesSection";
import SubjectsSection from "@/components/admin/SubjectsSection";
import AllocationsSection from "@/components/admin/AllocationsSection";
import GallerySection from "@/components/admin/GallerySection";
import HeroCarouselSection from "@/components/admin/HeroCarouselSection";
import TimetableSection from "@/components/admin/TimetableSection";
import StudentDirectorySection from "@/components/admin/StudentDirectorySection";
import { UnpaidFeesAlert } from "@/components/fees/UnpaidFeesAlert";
import IdCardsSection from "@/components/idcards/IdCardsSection";
import { StudentPortalCredentialsDialog, type StudentPortalCredentials } from "@/components/admin/StudentPortalCredentials";

// Existing Specialized Sections
import UsersRolesSection from "@/components/admin/UsersRolesSection";
import SettingsSection from "@/components/admin/SettingsSection";
import ProfileSection from "@/components/admin/ProfileSection";
import ExamManagementSection from "@/components/admin/ExamManagementSection";
import MarkSubmissionsSection from "@/components/admin/MarkSubmissionsSection";
import PendingApprovalsSection from "@/components/admin/PendingApprovalsSection";
import ParentsSection from "@/components/admin/ParentsSection";
import LibrarySection from "@/components/admin/LibrarySection";
import TransportSection from "@/components/admin/TransportSection";
import HostelSection from "@/components/admin/HostelSection";
import CommunicationSection from "@/components/dashboard/CommunicationSection";
import MessageSection from "@/components/admin/MessageSection";
import AttendanceSection from "@/components/admin/AttendanceSection";
import MapSection from "@/components/admin/MapSection";
import AdmissionSection from "@/components/admin/AdmissionSection";
import PromotionSection from "@/components/admin/PromotionSection";
import LearningMaterialsSection from "@/components/dashboard/LearningMaterialsSection";
import LearningAssignmentsSection from "@/components/teacher/LearningAssignmentsSection";
import AdminReportCardsSection from "@/components/admin/ReportCardsSection";
import ProjectsSection from "@/components/admin/ProjectsSection";

import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { api, getErrorMessage } from "@/lib/api";
import ModalShell from "@/components/ui/modal-shell";

import { confirmAction } from "@/lib/confirm";
const AdminDashboard = () => {
  const queryClient = useQueryClient();
  const [activeNav, setActiveNav] = useState("dashboard");
  const mainRef = useScrollToTopOnChange<HTMLElement>(activeNav);
  const [idCardSearch, setIdCardSearch] = useState("");
  const [directoryOwing, setDirectoryOwing] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  // A search carried over from the directory should not stick when the ID card page is opened again later.
  useEffect(() => { if (activeNav !== "id-cards") setIdCardSearch(""); if (activeNav !== "directory") setDirectoryOwing(false); }, [activeNav]);
  const [showModal, setShowModal] = useState<string | null>(null);

  // Hook Integration
  const { data: students, isLoading: isLoadingStudents, error: studentsError } = useStudents();
  const { data: classes } = useClasses();
  const { data: teachers, isLoading: isLoadingTeachers } = useTeachers();
  const { data: subjects, isLoading: isLoadingSubjects } = useSubjects();
  const { data: allocations = [] } = useAllocations();

  const createStudentMutation = useCreateStudent();
  const createTeacherMutation = useCreateTeacher();
  const createClassMutation = useCreateClass();
  const createSubjectMutation = useCreateSubject();
  const updateStudentMutation = useUpdateStudent();
  const deleteStudentMutation = useDeleteStudent();

  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [studentPortalCredentials, setStudentPortalCredentials] = useState<StudentPortalCredentials | null>(null);

  const handleEditStudent = (student: Student) => {
    setEditingStudent({ ...student });
  };

  const handleSaveStudentEdit = async () => {
    if (!editingStudent) return;
    if (!editingStudent.name?.trim()) {
      toast.error("Student name is required");
      return;
    }
    try {
      await updateStudentMutation.mutateAsync({
        id: editingStudent.id,
        data: {
          name: editingStudent.name.trim(),
          school_class: Number(editingStudent.school_class),
          gender: editingStudent.gender,
          status: editingStudent.status,
          date_of_birth: editingStudent.date_of_birth || undefined,
          address: editingStudent.address || "",
        }
      });
      toast.success("Student record updated successfully");
      setEditingStudent(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleDeleteStudent = async (student: Student) => {
    if (!(await confirmAction(`Delete ${student.name}'s student record? This cannot be undone.`))) return;
    try {
      await deleteStudentMutation.mutateAsync(student.id);
      toast.success("Student record deleted");
    } catch (error) {
      toast.error("Could not delete the student record");
    }
  };

  const updateRecord = async (path: string, id: number, data: Record<string, unknown>, label: string, queryKey: string) => {
    try { await api.patch(`${path}${id}/`, data); await queryClient.invalidateQueries({ queryKey: [queryKey] }); toast.success(`${label} updated`); }
    catch (error) { toast.error(getErrorMessage(error)); }
  };
  const deleteRecord = async (path: string, id: number, label: string, queryKey: string) => {
    if (!(await confirmAction(`Delete this ${label.toLowerCase()}? This may be blocked if it is in use.`))) return;
    try { await api.delete(`${path}${id}/`); await queryClient.invalidateQueries({ queryKey: [queryKey] }); toast.success(`${label} deleted`); }
    catch (error) { toast.error(getErrorMessage(error)); }
  };

  const handleEditTeacher = (teacher: Teacher) => {
    setEditingTeacher({ ...teacher });
  };

  const handleSaveTeacherEdit = async () => {
    if (!editingTeacher) return;
    if (!editingTeacher.name?.trim() || !editingTeacher.department?.trim()) {
      toast.error("Teacher name and department are required");
      return;
    }
    try {
      await api.patch(`/school/teachers/${editingTeacher.id}/`, {
        name: editingTeacher.name.trim(),
        department: editingTeacher.department.trim(),
        phone: editingTeacher.phone?.trim() || "",
      });
      await queryClient.invalidateQueries({ queryKey: ["teachers"] });
      toast.success("Teacher record updated successfully");
      setEditingTeacher(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleEditClass = (schoolClass: SchoolClass) => {
    setEditingClass({ ...schoolClass });
  };

  const handleSaveClassEdit = async () => {
    if (!editingClass) return;
    if (!editingClass.name?.trim()) {
      toast.error("Class name is required");
      return;
    }
    const cap = Number(editingClass.capacity);
    if (!Number.isInteger(cap) || cap < 1) {
      toast.error("Capacity must be a positive whole number");
      return;
    }
    try {
      await api.patch(`/school/classes/${editingClass.id}/`, {
        name: editingClass.name.trim(),
        capacity: cap,
      });
      await queryClient.invalidateQueries({ queryKey: ["classes"] });
      toast.success("Class record updated successfully");
      setEditingClass(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleEditSubject = (subject: Subject) => {
    setEditingSubject({ ...subject });
  };

  const handleSaveSubjectEdit = async () => {
    if (!editingSubject) return;
    if (!editingSubject.name?.trim() || !editingSubject.code?.trim()) {
      toast.error("Subject name and code are required");
      return;
    }
    try {
      await api.patch(`/school/subjects/${editingSubject.id}/`, {
        name: editingSubject.name.trim(),
        code: editingSubject.code.trim(),
        department: editingSubject.department?.trim() || "",
      });
      await queryClient.invalidateQueries({ queryKey: ["subjects"] });
      toast.success("Subject record updated successfully");
      setEditingSubject(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const [newStudent, setNewStudent] = useState({ name: "", school_class: "", gender: "Male" });
  const [newTeacher, setNewTeacher] = useState({ name: "", department: "", phone: "" });
  const [newClass, setNewClass] = useState({ name: "", capacity: 40 });
  const [newSubject, setNewSubject] = useState({ name: "", code: "", department: "" });
  const [newAllocation, setNewAllocation] = useState({ teacher: "", subject: "", school_class: "", periods: 5, room: "" });

  const handleCreateStudent = async () => {
    try {
      if (!newStudent.name?.trim()) {
        toast.error("Please enter student full name");
        return;
      }
      const selectedClassName = newStudent.school_class || (classes && classes[0]?.name);
      if (!selectedClassName) {
        toast.error("Please select a class");
        return;
      }
      const classId = classes?.find(c => c.name === selectedClassName)?.id;
      if (!classId) {
        toast.error("Invalid class selected");
        return;
      }
      const createdStudent = await createStudentMutation.mutateAsync({
        name: newStudent.name.trim(),
        school_class: classId,
        gender: newStudent.gender || "Male",
        status: "Active"
      });
      toast.success(`Student enrolled successfully with ID ${createdStudent.student_id}`);
      if (createdStudent.portal_credentials) setStudentPortalCredentials(createdStudent.portal_credentials);
      setShowModal(null);
      setNewStudent({ name: "", school_class: "", gender: "Male" });
    } catch (error) {
      toast.error(getErrorMessage(error) || "Failed to enroll student");
    }
  };

  const handleCreateTeacher = async () => {
    try {
      if (!newTeacher.name?.trim() || !newTeacher.department?.trim()) {
        toast.error("Name and Department are required");
        return;
      }
      const createdTeacher = await createTeacherMutation.mutateAsync({
        name: newTeacher.name.trim(),
        department: newTeacher.department.trim(),
        phone: newTeacher.phone?.trim() || ""
      });
      toast.success(`Teacher added successfully${createdTeacher.employee_id ? ` with Employee ID ${createdTeacher.employee_id}` : ""}`);
      setShowModal(null);
      setNewTeacher({ name: "", department: "", phone: "" });
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleCreateClass = async () => {
    try {
      if (!newClass.name) {
        toast.error("Class name is required");
        return;
      }
      await createClassMutation.mutateAsync({
        name: newClass.name,
        capacity: newClass.capacity,
        enrolled: 0
      });
      toast.success("Class created successfully");
      setShowModal(null);
      setNewClass({ name: "", capacity: 40 });
    } catch (error) {
      toast.error("Failed to create class");
    }
  };

  const handleCreateSubject = async () => {
    try {
      if (!newSubject.name || !newSubject.code) {
        toast.error("Subject name and code are required");
        return;
      }
      await createSubjectMutation.mutateAsync({
        name: newSubject.name,
        code: newSubject.code,
        department: newSubject.department
      });
      toast.success("Subject added successfully");
      setShowModal(null);
      setNewSubject({ name: "", code: "", department: "" });
    } catch (error) {
      toast.error("Failed to add subject");
    }
  };

  const handleCreateAllocation = async () => {
    if (!newAllocation.teacher || !newAllocation.subject || !newAllocation.school_class || !Number.isInteger(newAllocation.periods) || newAllocation.periods < 1 || newAllocation.periods > 35 || !newAllocation.room.trim()) {
      toast.error("Select a teacher, subject, class, room, and 1–35 weekly periods");
      return;
    }
    try {
      await api.post("/school/allocations/", {
        teacher: Number(newAllocation.teacher),
        subject: Number(newAllocation.subject),
        school_class: Number(newAllocation.school_class),
        periods: newAllocation.periods,
        room: newAllocation.room.trim(),
      });
      await queryClient.invalidateQueries({ queryKey: ["allocations"] });
      await queryClient.invalidateQueries({ queryKey: ["timetable"] });
      setNewAllocation({ teacher: "", subject: "", school_class: "", periods: 5, room: "" });
      setShowModal(null);
      toast.success("Teacher allocation saved");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const getPageTitle = () => {
    const titles: Record<string, string> = {
      dashboard: "Admin Dashboard",
      students: "Students",
      admission: "Students",
      promotion: "Students",
      teachers: "Teachers",
      "add-teacher": "Teachers",
      allocations: "Subject & Class Assignments",
      parents: "Parents",
      library: "Library",
      "learning-materials": "Learning Materials & Notes",
      "learning-assignments": "Learning Assignments",
      account: "Account",
      classes: "Classes",
      "add-class": "Classes",
      subjects: "Subjects",
      "add-subject": "Subjects",
      timetable: "Class Routine",
      attendance: "Attendance",
      exam: "Exam Management",
      "exam-management": "Exam Management",
      "pending-approvals": "Pending Approvals",
      projects: "Projects",
      transport: "Transport",
      hostel: "Hostel",
      notice: "Communications",
      message: "Messages",
      gallery: "Pictures & Gallery",
      "hero-carousel": "Hero Carousel",
      map: "Map",
      "report-cards": "Report Cards",
      directory: "School Directory",
      "id-cards": "Student ID Cards",
      "users-roles": "User Accounts & Roles",
      roles: "User Accounts & Roles",
      settings: "Settings",
      "system-setup": "Settings",
      cache: "Settings",
      profile: "Profile",
    };
    return titles[activeNav] || "Dashboard";
  };

  const renderContent = () => {
    switch (activeNav) {
      case "dashboard": return (<div className="space-y-6"><UnpaidFeesAlert onReview={() => { setDirectoryOwing(true); setActiveNav("directory"); }} /><WelcomeBanner role="Admin" actions={[{ label: "Students", onClick: () => setActiveNav("students") }, { label: "Notices", onClick: () => setActiveNav("notice") }]} /><DashboardOverview /><AdminDashboardCharts /></div>);
      case "students": return (
        <StudentsSection
          students={students}
          isLoading={isLoadingStudents}
          error={studentsError}
          classes={classes}
          onAddStudent={() => {
            setNewStudent({
              name: "",
              school_class: classes?.[0]?.name || "",
              gender: "Male"
            });
            setShowModal("addStudent");
          }}
          onEditStudent={handleEditStudent}
          onDeleteStudent={handleDeleteStudent}
        />
      );
      case "id-cards": return <IdCardsSection key={idCardSearch} isAdmin initialSearch={idCardSearch} />;
      case "directory": return <StudentDirectorySection key={String(directoryOwing)} initialFeeFilter={directoryOwing ? "owing" : "all"} onManageGuardians={() => setActiveNav("parents")} onOpenIdCards={(search) => { setIdCardSearch(search); setActiveNav("id-cards"); }} />;
      case "admission": return <AdmissionSection />;
      case "promotion": return <PromotionSection />;
      case "teachers":
      case "add-teacher": return (
        <TeachersSection
          teachers={teachers}
          classes={classes}
          subjects={subjects}
          allocations={allocations}
          isLoading={isLoadingTeachers}
          onAddTeacher={() => { setNewTeacher({ name: "", department: "", phone: "" }); setShowModal("addTeacher"); }}
          onEditTeacher={handleEditTeacher}
          onDeleteTeacher={teacher => void deleteRecord("/school/teachers/", Number(teacher.id), "Teacher", "teachers")}
          onAssignClassTeacher={(classId, teacherId) => void updateRecord(
            "/school/classes/",
            classId,
            { class_teacher: teacherId },
            "Class teacher assignment",
            "classes",
          )}
        />
      );
      case "classes":
      case "add-class": return (
        <ClassesSection
          classes={classes}
          onAddClass={() => setShowModal("addClass")}
          onEditClass={handleEditClass}
          onDeleteClass={schoolClass => void deleteRecord("/school/classes/", Number(schoolClass.id), "Class", "classes")}
        />
      );
      case "subjects":
      case "add-subject": return (
        <SubjectsSection
          subjects={subjects}
          onAddSubject={() => setShowModal("addSubject")}
          onEditSubject={handleEditSubject}
          onDeleteSubject={subject => void deleteRecord("/school/subjects/", Number(subject.id), "Subject", "subjects")}
        />
      );
      case "allocations": return (
        <AllocationsSection
          allocations={allocations}
          onAddAllocation={() => setShowModal("addAllocation")}
        />
      );
      case "gallery": return (
        <GallerySection />
      );
      case "hero-carousel": return <HeroCarouselSection />;
      case "timetable": return <TimetableSection classes={classes || []} />;
      case "users-roles":
      case "roles": return <UsersRolesSection activeSubNav={activeNav} />;
      case "settings":
      case "system-setup":
      case "cache": return <SettingsSection activeSubNav={activeNav} />;
      case "backups": return <BackupSection />;
      case "profile": return <ProfileSection />;
      case "parents": return <ParentsSection />;
      case "library": return <LibrarySection classes={(classes || []).map((c) => ({ id: c.id, name: c.name }))} subjects={(subjects || []).map((s) => ({ id: s.id, name: s.name }))} />;
      case "learning-materials": return (
        <LearningMaterialsSection
          classes={(classes || []).map((c) => ({ id: c.id, name: c.name }))}
          subjects={(subjects || []).map((s) => ({ id: s.id, name: s.name }))}
          uploadedBy="School Administrator"
          canManageAll
          emptyHint="No notes or materials have been uploaded yet. Upload lesson notes, syllabi, past papers, or videos from your computer."
        />
      );
      case "learning-assignments": return <LearningAssignmentsSection allocations={allocations} adminMode />;
      case "account": return <DashboardOverview />;
      case "attendance": return <AttendanceSection />;
      case "exam":
      case "exam-management": return <div className="space-y-6"><MarkSubmissionsSection /><ExamManagementSection /></div>;
      case "pending-approvals": return <PendingApprovalsSection />;
      case "projects": return <ProjectsSection />;
      case "transport": return <TransportSection />;
      case "hostel": return <HostelSection />;
      case "notice": return <CommunicationSection role="admin" classes={classes || []} students={students || []} />;
      case "message": return <MessageSection />;
      case "report-cards": return <AdminReportCardsSection classes={classes || []} />;
      case "map": return <MapSection />;
      default: return <DashboardOverview />;
    }
  };

  return (
    <div className="min-h-screen flex bg-background w-full dashboard-3d">
      <AdminSidebar
        activeNav={activeNav}
        setActiveNav={setActiveNav}
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
        mobileOpen={mobileSidebarOpen}
        setMobileOpen={setMobileSidebarOpen}
      />

      <div className="flex-1 flex flex-col overflow-hidden">
        <AdminHeader
          title={getPageTitle()}
          breadcrumb={`Home > ${getPageTitle()}`}
          onMenuClick={() => setMobileSidebarOpen(true)}
        />

        <main ref={mainRef} className="flex-1 overflow-auto bg-secondary/10 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-[1600px] space-y-6">
            {renderContent()}
          </div>
        </main>
      </div>

      <Toaster />

      {/* Dynamic Modals */}
      {showModal && (
        <ModalShell onClose={() => setShowModal(null)} overlayClassName="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-in fade-in duration-300" className="bg-card rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl border border-border animate-in zoom-in-95 duration-300">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-heading text-2xl font-bold text-foreground">
                {showModal === "addStudent" && "Enroll New Student"}
                {showModal === "addTeacher" && "Add New Teacher"}
                {showModal === "addClass" && "Create New Class"}
                {showModal === "addSubject" && "Add New Subject"}
                {showModal === "addAllocation" && "New Allocation"}
              </h3>
            </div>

            <div className="space-y-5">
              {showModal === "addStudent" && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Full Name</label>
                    <input type="text" className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 transition-all" value={newStudent.name} onChange={e => setNewStudent({ ...newStudent, name: e.target.value })} placeholder="e.g. John Doe" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Student ID</label>
                      <span className="text-[10px] text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded font-medium">
                        Server assigned
                      </span>
                    </div>
                    <p className="rounded-xl border border-border bg-background p-3 font-mono font-semibold text-primary">AbleGodStudent00001, then increments automatically</p>
                    <p className="text-[11px] text-muted-foreground ml-1">The server assigns the next unused ID when enrollment is saved.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Class</label>
                      <select className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 transition-all" value={newStudent.school_class || (classes && classes[0]?.name) || ""} onChange={e => setNewStudent({ ...newStudent, school_class: e.target.value })}>
                        <option value="">Select</option>
                        {classes?.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Gender</label>
                      <select className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 transition-all" value={newStudent.gender || "Male"} onChange={e => setNewStudent({ ...newStudent, gender: e.target.value })}>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              {showModal === "addTeacher" && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Full Name</label>
                    <input type="text" className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 transition-all" value={newTeacher.name} onChange={e => setNewTeacher({ ...newTeacher, name: e.target.value })} placeholder="Dr. Jane Smith" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Department</label>
                    <input type="text" className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 transition-all" value={newTeacher.department} onChange={e => setNewTeacher({ ...newTeacher, department: e.target.value })} placeholder="e.g. Mathematics" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Phone Number</label>
                    <input type="text" className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 transition-all" value={newTeacher.phone} onChange={e => setNewTeacher({ ...newTeacher, phone: e.target.value })} placeholder="+263..." />
                  </div>
                </>
              )}

              {showModal === "addClass" && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Class Name</label>
                    <input type="text" className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 transition-all" value={newClass.name} onChange={e => setNewClass({ ...newClass, name: e.target.value })} placeholder="e.g. Form 4A" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Max Capacity</label>
                    <input type="number" className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 transition-all" value={newClass.capacity} onChange={e => setNewClass({ ...newClass, capacity: parseInt(e.target.value) })} />
                  </div>
                </>
              )}

              {showModal === "addSubject" && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Subject Name</label>
                    <input type="text" className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 transition-all" value={newSubject.name} onChange={e => setNewSubject({ ...newSubject, name: e.target.value })} placeholder="e.g. Biology" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Code</label>
                      <input type="text" className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 transition-all" value={newSubject.code} onChange={e => setNewSubject({ ...newSubject, code: e.target.value })} placeholder="BIO-01" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Dept</label>
                      <input type="text" className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 transition-all" value={newSubject.department} onChange={e => setNewSubject({ ...newSubject, department: e.target.value })} placeholder="Science" />
                    </div>
                  </div>
                </>
              )}

              {showModal === "addAllocation" && (
                <>
                  <label className="block space-y-1.5 text-xs font-bold uppercase text-muted-foreground">Teacher
                    <select className="w-full rounded-xl border border-border bg-background p-2.5 text-sm font-normal normal-case text-foreground" value={newAllocation.teacher} onChange={e => setNewAllocation({ ...newAllocation, teacher: e.target.value })}>
                      <option value="">Select teacher</option>{teachers?.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </label>
                  <label className="block space-y-1.5 text-xs font-bold uppercase text-muted-foreground">Subject
                    <select className="w-full rounded-xl border border-border bg-background p-2.5 text-sm font-normal normal-case text-foreground" value={newAllocation.subject} onChange={e => setNewAllocation({ ...newAllocation, subject: e.target.value })}>
                      <option value="">Select subject</option>{subjects?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </label>
                  <label className="block space-y-1.5 text-xs font-bold uppercase text-muted-foreground">Class
                    <select className="w-full rounded-xl border border-border bg-background p-2.5 text-sm font-normal normal-case text-foreground" value={newAllocation.school_class} onChange={e => setNewAllocation({ ...newAllocation, school_class: e.target.value })}>
                      <option value="">Select class</option>{classes?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                  <label className="block space-y-1.5 text-xs font-bold uppercase text-muted-foreground">Periods per week
                    <input type="number" min={1} max={35} className="w-full rounded-xl border border-border bg-background p-2.5 text-sm font-normal normal-case text-foreground" value={newAllocation.periods} onChange={e => setNewAllocation({ ...newAllocation, periods: Number(e.target.value) })}/>
                  </label>
                  <label className="block space-y-1.5 text-xs font-bold uppercase text-muted-foreground">Room / venue
                    <input type="text" placeholder="e.g. Room 14 or Science Lab" className="w-full rounded-xl border border-border bg-background p-2.5 text-sm font-normal normal-case text-foreground" value={newAllocation.room} onChange={e => setNewAllocation({ ...newAllocation, room: e.target.value })}/>
                  </label>
                </>
              )}

              {/* Action Buttons */}
              <div className="flex gap-4 pt-6">
                <Button variant="outline" onClick={() => setShowModal(null)} className="flex-1 rounded-xl h-11">Cancel</Button>
                <Button
                  variant="gold"
                  className="flex-1 rounded-xl h-11 font-bold shadow-lg shadow-accent/20"
                  onClick={() => {
                    if (showModal === "addStudent") handleCreateStudent();
                    if (showModal === "addTeacher") handleCreateTeacher();
                    if (showModal === "addClass") handleCreateClass();
                    if (showModal === "addSubject") handleCreateSubject();
                    if (showModal === "addAllocation") void handleCreateAllocation();
                  }}
                  disabled={createStudentMutation.isPending || createTeacherMutation.isPending || createClassMutation.isPending || createSubjectMutation.isPending}
                >
                  Confirm & Save
                </Button>
              </div>
            </div>
          </ModalShell>
      )}

      {/* Edit Student Modal */}
      {editingStudent && (
        <ModalShell onClose={() => setEditingStudent(null)} overlayClassName="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-in fade-in duration-300" className="bg-card rounded-2xl p-8 max-w-lg w-full mx-4 shadow-2xl border border-border animate-in zoom-in-95 duration-300 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-heading text-2xl font-bold text-foreground">Edit Student Record</h3>
            </div>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Full Name</label>
                <input
                  type="text"
                  className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                  value={editingStudent.name}
                  onChange={e => setEditingStudent({ ...editingStudent, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Student ID</label>
                <input
                  type="text"
                  disabled
                  className="w-full p-2.5 bg-background border border-border rounded-xl text-muted-foreground"
                  value={editingStudent.student_id}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Class</label>
                  <select
                    className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                    value={editingStudent.school_class}
                    onChange={e => setEditingStudent({ ...editingStudent, school_class: Number(e.target.value) })}
                  >
                    {classes?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Gender</label>
                  <select
                    className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                    value={editingStudent.gender}
                    onChange={e => setEditingStudent({ ...editingStudent, gender: e.target.value })}
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Status</label>
                  <select
                    className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                    value={editingStudent.status}
                    onChange={e => setEditingStudent({ ...editingStudent, status: e.target.value as "Active" | "Inactive" })}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Date of Birth</label>
                  <input
                    type="date"
                    className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                    value={editingStudent.date_of_birth ?? ""}
                    onChange={e => setEditingStudent({ ...editingStudent, date_of_birth: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Residential Address</label>
                <input
                  type="text"
                  placeholder="e.g. 124 Main Street, Harare"
                  className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                  value={editingStudent.address ?? ""}
                  onChange={e => setEditingStudent({ ...editingStudent, address: e.target.value })}
                />
              </div>
              <div className="flex gap-4 pt-4">
                <Button variant="outline" onClick={() => setEditingStudent(null)} className="flex-1 rounded-xl h-11">Cancel</Button>
                <Button variant="gold" onClick={handleSaveStudentEdit} className="flex-1 rounded-xl h-11 font-bold shadow-lg shadow-accent/20">Save Changes</Button>
              </div>
            </div>
          </ModalShell>
      )}

      {/* Edit Teacher Modal */}
      {editingTeacher && (
        <ModalShell onClose={() => setEditingTeacher(null)} overlayClassName="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-in fade-in duration-300" className="bg-card rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl border border-border animate-in zoom-in-95 duration-300">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-heading text-2xl font-bold text-foreground">Edit Teacher Profile</h3>
            </div>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Full Name</label>
                <input
                  type="text"
                  className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                  value={editingTeacher.name}
                  onChange={e => setEditingTeacher({ ...editingTeacher, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Department</label>
                <input
                  type="text"
                  className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                  value={editingTeacher.department}
                  onChange={e => setEditingTeacher({ ...editingTeacher, department: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Phone Number</label>
                <input
                  type="text"
                  className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                  value={editingTeacher.phone ?? ""}
                  onChange={e => setEditingTeacher({ ...editingTeacher, phone: e.target.value })}
                />
              </div>
              <div className="flex gap-4 pt-4">
                <Button variant="outline" onClick={() => setEditingTeacher(null)} className="flex-1 rounded-xl h-11">Cancel</Button>
                <Button variant="gold" onClick={handleSaveTeacherEdit} className="flex-1 rounded-xl h-11 font-bold shadow-lg shadow-accent/20">Save Changes</Button>
              </div>
            </div>
          </ModalShell>
      )}

      {/* Edit Class Modal */}
      {editingClass && (
        <ModalShell onClose={() => setEditingClass(null)} overlayClassName="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-in fade-in duration-300" className="bg-card rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl border border-border animate-in zoom-in-95 duration-300">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-heading text-2xl font-bold text-foreground">Edit Class</h3>
            </div>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Class Name</label>
                <input
                  type="text"
                  className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                  value={editingClass.name}
                  onChange={e => setEditingClass({ ...editingClass, name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Max Capacity</label>
                <input
                  type="number"
                  min={1}
                  className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                  value={editingClass.capacity}
                  onChange={e => setEditingClass({ ...editingClass, capacity: Number(e.target.value) })}
                />
              </div>
              <div className="flex gap-4 pt-4">
                <Button variant="outline" onClick={() => setEditingClass(null)} className="flex-1 rounded-xl h-11">Cancel</Button>
                <Button variant="gold" onClick={handleSaveClassEdit} className="flex-1 rounded-xl h-11 font-bold shadow-lg shadow-accent/20">Save Changes</Button>
              </div>
            </div>
          </ModalShell>
      )}

      {/* Edit Subject Modal */}
      {editingSubject && (
        <ModalShell onClose={() => setEditingSubject(null)} overlayClassName="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 animate-in fade-in duration-300" className="bg-card rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl border border-border animate-in zoom-in-95 duration-300">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-heading text-2xl font-bold text-foreground">Edit Subject</h3>
            </div>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Subject Name</label>
                <input
                  type="text"
                  className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                  value={editingSubject.name}
                  onChange={e => setEditingSubject({ ...editingSubject, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Code</label>
                  <input
                    type="text"
                    className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                    value={editingSubject.code}
                    onChange={e => setEditingSubject({ ...editingSubject, code: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold uppercase text-muted-foreground ml-1">Department</label>
                  <input
                    type="text"
                    className="w-full p-2.5 bg-background border border-border rounded-xl outline-none focus:ring-2 focus:ring-primary/20 text-foreground"
                    value={editingSubject.department}
                    onChange={e => setEditingSubject({ ...editingSubject, department: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex gap-4 pt-4">
                <Button variant="outline" onClick={() => setEditingSubject(null)} className="flex-1 rounded-xl h-11">Cancel</Button>
                <Button variant="gold" onClick={handleSaveSubjectEdit} className="flex-1 rounded-xl h-11 font-bold shadow-lg shadow-accent/20">Save Changes</Button>
              </div>
            </div>
          </ModalShell>
      )}
      {studentPortalCredentials && <StudentPortalCredentialsDialog credentials={studentPortalCredentials} onClose={() => setStudentPortalCredentials(null)} />}
    </div>
  );
};

export default AdminDashboard;
