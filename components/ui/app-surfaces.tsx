import { createElement, type ComponentPropsWithRef } from "react";

type SurfaceTag = "main" | "section" | "article" | "aside" | "div" | "form" | "dl";
type SurfaceProps<Tag extends SurfaceTag> = { as?: Tag } & ComponentPropsWithRef<Tag>;

/**
 * Page and card composition share one typed contract, including form handlers,
 * refs and accessible region labels. `as` preserves the caller's actual element.
 * The internal compatibility classes retain the frozen stylesheet's geometry;
 * application screens must use these components instead of those classes.
 */
export function AppPage<Tag extends SurfaceTag = "main">({ as, ...props }: SurfaceProps<Tag>) {
  return createElement(as ?? "main", { ...props, className: ["premium-page", props.className].filter(Boolean).join(" ") });
}

export function AppSurface<Tag extends SurfaceTag = "section">({ as, ...props }: SurfaceProps<Tag>) {
  return createElement(as ?? "section", { ...props, className: ["premium-surface", props.className].filter(Boolean).join(" ") });
}
