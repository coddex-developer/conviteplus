import {
  Bell,
  CloudUpload,
  LayoutTemplate,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";

export type SettingsCategory =
  | "profile"
  | "notifications"
  | "email"
  | "templates"
  | "oauth"
  | "cloudinary";

const icons = {
  profile: UserRound,
  notifications: Bell,
  email: Mail,
  templates: LayoutTemplate,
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
