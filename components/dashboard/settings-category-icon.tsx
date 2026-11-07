import {
  Bell,
  CloudUpload,
  ShieldCheck,
  UserRound,
} from "lucide-react";

export type SettingsCategory = "profile" | "notifications" | "oauth" | "cloudinary";

const icons = {
  profile: UserRound,
  notifications: Bell,
  oauth: ShieldCheck,
  cloudinary: CloudUpload,
};

export function SettingsCategoryIcon({
  category,
  className = "size-5 shrink-0",
}: {
  category: SettingsCategory;
  className?: string;
}) {
  const Icon = icons[category];
  return <Icon aria-hidden="true" className={className} />;
}
