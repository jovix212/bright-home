export const OUTREACH_STATUSES = [
  "NEW",
  "TEXTED",
  "CALLED_NOT_INTERESTED",
  "APPOINTMENT_MADE",
  "APPOINTMENT_DONE",
  "CONVERTED",
  "REJECTED",
] as const;

export type OutreachStatus = (typeof OUTREACH_STATUSES)[number];

export function outreachStatusLabel(status: string): string {
  switch (status) {
    case "NEW":
      return "New";
    case "TEXTED":
      return "WhatsApp / Email Texted";
    case "CALLED_NOT_INTERESTED":
      return "Called Not Interested";
    case "APPOINTMENT_MADE":
      return "Appointment Made";
    case "APPOINTMENT_DONE":
      return "Appointment Done";
    case "CONVERTED":
      return "Converted Leads";
    case "REJECTED":
      return "Rejected Leads";
    default:
      return status;
  }
}

export function outreachStatusStyle(
  status: string,
): { bg: string; fg: string; border: string } {
  switch (status) {
    case "NEW":
      return { bg: "rgba(100,116,139,0.1)", fg: "#64748b", border: "rgba(100,116,139,0.25)" };
    case "TEXTED":
      return { bg: "rgba(59,130,246,0.12)", fg: "#3b82f6", border: "rgba(59,130,246,0.3)" };
    case "CALLED_NOT_INTERESTED":
      return { bg: "rgba(245,158,11,0.12)", fg: "#d97706", border: "rgba(245,158,11,0.3)" };
    case "APPOINTMENT_MADE":
      return { bg: "rgba(139,92,246,0.12)", fg: "#8b5cf6", border: "rgba(139,92,246,0.3)" };
    case "APPOINTMENT_DONE":
      return { bg: "rgba(20,184,166,0.12)", fg: "#0d9488", border: "rgba(20,184,166,0.3)" };
    case "CONVERTED":
      return { bg: "rgba(34,197,94,0.12)", fg: "#16a34a", border: "rgba(34,197,94,0.3)" };
    case "REJECTED":
      return { bg: "rgba(239,68,68,0.12)", fg: "#dc2626", border: "rgba(239,68,68,0.3)" };
    default:
      return { bg: "rgba(100,116,139,0.1)", fg: "#64748b", border: "rgba(100,116,139,0.2)" };
  }
}
