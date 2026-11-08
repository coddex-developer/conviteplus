import { redirect } from "next/navigation";

export default function CloudinarySettingsPage() {
  redirect("/dashboard/settings?tab=cloudinary");
}
