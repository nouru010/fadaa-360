import { redirect } from "next/navigation";

export default function ReceptionIndex() {
  // الحماية في layout.tsx (استقبال أو إدارة فقط)
  redirect("/reception/check-in");
}
