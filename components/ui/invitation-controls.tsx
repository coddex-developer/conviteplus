import type { ComponentProps } from "react";

/** Frozen DOM adapters for protected invitation renderers: no token, class or behavior changes. */
export function InvitationButton(props: ComponentProps<"button">) { return <button {...props} />; }
export function InvitationInput(props: ComponentProps<"input">) { return <input {...props} />; }
export function InvitationSelect(props: ComponentProps<"select">) { return <select {...props} />; }
export function InvitationTextarea(props: ComponentProps<"textarea">) { return <textarea {...props} />; }
