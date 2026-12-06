import { redirect } from "next/navigation";

export default function ReceptionIndex() {
  redirect("/reception/check-in");
}
