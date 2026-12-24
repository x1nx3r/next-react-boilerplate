export type AttendanceTab = "sites" | "shifts" | "schedules";

export type CompanyOption = {
  id: string;
  code: string;
  name: string;
};

export type EmployeeOption = {
  id: string;
  label: string;
};

export type {
  ScheduleView,
  ShiftView,
  SiteView,
} from "@/lib/attendance/serialize";
