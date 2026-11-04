/** Presentation aliases only; teacherViewer and each writer own authorization. */
export type TeacherProfileTask = "teaching" | "pay" | "setup";
export type TeacherProfileSection = "students" | "trend" | "earnings" | "collections" | "basis" | "profile" | "rules" | "assignments";
export type TeacherProfileView = { task: TeacherProfileTask; section: TeacherProfileSection; anchor?: string; legacy: boolean };
export type TeacherProfileCapabilities = { own: boolean; canManage: boolean; canAssign: boolean; canManageLogin: boolean };

export function teacherProfileView(input: { tab?: string; section?: string }, access: TeacherProfileCapabilities): TeacherProfileView | null {
  const profile = access.canManage || access.canManageLogin;
  const defaultSetup = profile ? "profile" : access.canAssign ? "assignments" : "rules";
  const view = (task: TeacherProfileTask, section: TeacherProfileSection, legacy = false, anchor?: string): TeacherProfileView => ({ task, section, legacy, ...(anchor ? { anchor } : {}) });
  switch (input.tab) {
    case "subjects": return view("teaching", "students", true, "teacher-students");
    case "trend": return view("teaching", "trend", true);
    case "statement": return view("pay", "earnings", true, "teacher-statement");
    case "collections": return view("pay", "collections", true, "teacher-collections");
    case "rules": return access.own ? view("pay", "basis", true, "teacher-pay-basis") : view("setup", "rules", true);
    case "details": return access.own || !access.canManage && !access.canAssign ? null : view("setup", access.canManage ? "profile" : "assignments", true);
    case "access": return access.own || !access.canManageLogin ? null : view("setup", "profile", true, "teacher-access");
    case "setup": {
      if (access.own) return null;
      const section = input.section ?? defaultSetup;
      if (section === "profile" && profile || section === "rules" || section === "assignments" && access.canAssign) return view("setup", section as TeacherProfileSection);
      return null;
    }
    case "pay": {
      const section = input.section ?? "earnings";
      return ["earnings", "collections", "basis"].includes(section) ? view("pay", section as TeacherProfileSection) : null;
    }
    default: return view("teaching", input.section === "trend" ? "trend" : "students");
  }
}
