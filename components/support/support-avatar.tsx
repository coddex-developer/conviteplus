"use client";

import Image from "next/image";
import { useState } from "react";

export function SupportAvatar({ name, picture, size }: {
  name: string;
  picture?: string | null;
  size: 36 | 40;
}) {
  const [failedSource, setFailedSource] = useState<string>();
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();

  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-app-brand-soft text-xs font-semibold text-app-brand-ink ${size === 36 ? "size-9" : "size-10"}`}>
      {picture && picture !== failedSource ? (
        <Image src={picture} width={size} height={size} alt="" unoptimized referrerPolicy="no-referrer"
          className="size-full object-cover" onError={() => setFailedSource(picture)} />
      ) : initials}
    </span>
  );
}
