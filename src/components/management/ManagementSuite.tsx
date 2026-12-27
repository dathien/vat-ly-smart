import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { StudentDashboardData, TeacherBootstrapData } from '../../services/lmsApi';
import { AuthUserProfile } from '../../types/lms';
import { ExamPaper, ExamSet, NavSectionId, QuestionItem } from '../../types/physics';
import { AccountCenterPanel, AuthPortals } from '../auth/AuthPortals';
import { StudentWorkspace } from './StudentWorkspace';
import { TeacherAnalyticsDashboard } from './TeacherAnalyticsDashboard';
import { TeacherAssignmentsMonitor } from './TeacherAssignmentsMonitor';
import { TeacherClassesStudents } from './TeacherClassesStudents';

export type ManagementSectionId =
  | 'teacher-overview'
  | 'classes'
  | 'students'
  | 'assignments'
  | 'assign-homework'
  | 'assign-test'
  | 'online-exam-admin'
  | 'assign-lab'
  | 'monitoring'
  | 'grading'
  | 'reports'
  | 'student-overview'
  | 'student-tasks'
  | 'student-lab-reports'
  | 'student-notifications'
  | 'results'
  | 'account';

interface ManagementSuiteProps {
  section: ManagementSectionId;
  authUser: AuthUserProfile | null;
  mustChangePassword?: boolean;
  teacherData: TeacherBootstrapData | null;
  studentData: StudentDashboardData | null;
  exams: ExamPaper[];
  examSets: ExamSet[];
  questions: QuestionItem[];
  onAuthenticated: (user: AuthUserProfile, mustChangePassword?: boolean) => void;
  onLoggedOut: () => void;
  onRefreshData: () => void;
  onOpenExperiment: (expId: string) => void;
  onEnterExamRoom: (assignmentId: string, reviewAttemptId?: string) => void;
  onNavigate: (sec: NavSectionId) => void;
}

export const ManagementSuite: React.FC<ManagementSuiteProps> = ({
  section,
  authUser,
  mustChangePassword,
  teacherData,
  studentData,
  exams,
  examSets,
  questions,
  onAuthenticated,
  onLoggedOut,
  onRefreshData,
  onOpenExperiment,
  onEnterExamRoom,
  onNavigate,
}) => {
  // Unauthenticated gate -> show Góc Học sinh / Góc Giáo viên login portals
  if (!authUser) {
    return (
      <div className="space-y-4">
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 flex items-center gap-3 text-sm text-sky-950">
          <ShieldAlert className="w-5 h-5 text-sky-700 shrink-0" />
          <span>
            Học sinh đăng nhập bằng <strong>Họ và tên</strong> cùng <strong>Mã học sinh</strong> do giáo viên cấp. Giáo viên đăng nhập qua <strong>Góc Giáo viên</strong>.
          </span>
        </div>
        <AuthPortals
          currentUser={null}
          onAuthenticated={onAuthenticated}
          onLoggedOut={onLoggedOut}
        />
      </div>
    );
  }

  if (section === 'account') {
    return (
      <AccountCenterPanel
        currentUser={authUser}
        approvals={teacherData?.approvals || []}
        studentClasses={studentData?.classes || []}
        onRefreshBootstrap={onRefreshData}
        onLoggedOut={onLoggedOut}
      />
    );
  }

  const isTeacher = (authUser.role === 'teacher' || authUser.role === 'admin') && authUser.status === 'active';

  // Teacher LMS Routes
  if (
    section === 'teacher-overview' ||
    section === 'reports' ||
    section === 'classes' ||
    section === 'students' ||
    section === 'assignments' ||
    section === 'assign-homework' ||
    section === 'assign-test' ||
    section === 'online-exam-admin' ||
    section === 'assign-lab' ||
    section === 'monitoring' ||
    section === 'grading'
  ) {
    if (!isTeacher) {
      return (
        <StudentWorkspace
          section="student-overview"
          currentUser={authUser}
          classes={studentData?.classes || []}
          assignments={studentData?.assignments || []}
          attempts={studentData?.attempts || []}
          labReports={studentData?.labReports || []}
          notifications={studentData?.notifications || []}
          onRefresh={onRefreshData}
          onEnterExamRoom={onEnterExamRoom}
          onOpenExperiment={onOpenExperiment}
          onNavigate={onNavigate}
          onLoggedOut={onLoggedOut}
        />
      );
    }

    const tData = teacherData || {
      classes: [],
      students: [],
      assignments: [],
      attempts: [],
      labReports: [],
      notifications: [],
      approvals: [],
      syncedVariantIds: [],
    };

    if (section === 'teacher-overview' || section === 'reports') {
      return (
        <TeacherAnalyticsDashboard
          section={section}
          classes={tData.classes}
          students={tData.students}
          assignments={tData.assignments}
          attempts={tData.attempts}
          labReports={tData.labReports}
          onNavigate={onNavigate}
        />
      );
    }

    if (section === 'classes' || section === 'students') {
      return (
        <TeacherClassesStudents
          section={section}
          classes={tData.classes}
          students={tData.students}
          onRefresh={onRefreshData}
        />
      );
    }

    return (
      <TeacherAssignmentsMonitor
        section={section}
        classes={tData.classes}
        students={tData.students}
        assignments={tData.assignments}
        attempts={tData.attempts}
        labReports={tData.labReports}
        exams={exams}
        examSets={examSets}
        questions={questions}
        onRefresh={onRefreshData}
      />
    );
  }

  // Student LMS Routes
  const sData = studentData || {
    classes: [],
    assignments: [],
    attempts: [],
    labReports: [],
    notifications: [],
    serverNow: new Date().toISOString(),
  };

  return (
    <StudentWorkspace
      section={section}
      currentUser={authUser}
      classes={sData.classes}
      assignments={sData.assignments}
      attempts={sData.attempts}
      labReports={sData.labReports}
      notifications={sData.notifications}
      onRefresh={onRefreshData}
      onEnterExamRoom={onEnterExamRoom}
      onOpenExperiment={onOpenExperiment}
      onNavigate={onNavigate}
      onLoggedOut={onLoggedOut}
    />
  );
};
