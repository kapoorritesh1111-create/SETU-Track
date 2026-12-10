import { redirect } from "next/navigation";

// Keep old bookmarks working and use the same guarded editor as My week.
export default function NewEntry() {
  redirect("/timesheet?log=1");
}
