import type { Metadata } from "next";
import { StaffConsole } from "@/components/admin/staff-console";

export const metadata: Metadata = {
  title: "Staff workspace",
  robots: { index: false, follow: false, noarchive: true },
};

export default function AdminPage() {
  return <StaffConsole />;
}
