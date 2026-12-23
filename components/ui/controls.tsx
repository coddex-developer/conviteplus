"use client";

import { Children, Fragment, isValidElement, useCallback, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode, type Ref } from "react";
import { Button as BaseButton } from "@base-ui/react/button";
import { Input as BaseInput } from "@base-ui/react/input";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown, Upload } from "lucide-react";
import "./controls.css";

const classes = (...values: (string | undefined)[]) => values.filter(Boolean).join(" ");
function assignRef<T>(ref: Ref<T> | undefined, value: T | null) { if (typeof ref === "function") ref(value); else if (ref) ref.current = value; }

/** Existing actions retain their form type and visual variants; interaction rules are shared. */
export function ControlButton({ className, type = "submit", ...props }: ComponentProps<"button">) {
  return <BaseButton {...props} type={type} className={classes("cp-control-button", className)} />;
}

export function ControlInput({ className, ...props }: ComponentProps<"input">) {
  if (props.type === "file") return <FileControl {...props} className={className} />;
  if (["hidden", "checkbox", "radio", "range", "color"].includes(props.type ?? "")) return <input {...props} className={classes(props.type === "checkbox" || props.type === "radio" ? "cp-control-choice" : undefined, className)} />;
  return <BaseInput {...props} className={classes("cp-control-input", className)} />;
}
export function ControlTextarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea {...props} className={classes("cp-control-input cp-control-textarea", className)} />;
}

function FileControl({ ref, className, onChange, onInvalid, hidden, ...props }: ComponentProps<"input">) {
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  useEffect(() => {
    const owner = input.current?.form;
    const reset = (event: Event) => queueMicrotask(() => { if (!event.defaultPrevented) setFileName(""); });
    owner?.addEventListener("reset", reset);
    return () => owner?.removeEventListener("reset", reset);
  }, []);
  // Existing crop/upload triggers keep their actual input, ref and original DOM position.
  if (hidden || /(?:^|\s)(?:hidden|sr-only)(?:\s|$)/.test(className ?? "")) return <input {...props} ref={ref} hidden={hidden} className={className} onChange={onChange} onInvalid={onInvalid} />;
  return <span className={classes("cp-control-file", className)}>
    <input {...props} ref={node => { input.current = node; assignRef(ref, node); }} className="cp-control-proxy" tabIndex={-1} aria-hidden="true" onInvalid={event => { event.preventDefault(); onInvalid?.(event); input.current?.parentElement?.querySelector<HTMLButtonElement>("button")?.focus(); }} onChange={event => { setFileName(event.currentTarget.files?.[0]?.name ?? ""); onChange?.(event); }} />
    <ControlButton type="button" disabled={props.disabled} className="cp-control-file-trigger" onClick={() => input.current?.click()}><Upload size={18} aria-hidden="true" />Escolher arquivo</ControlButton>
    <span aria-live="polite" className="cp-control-file-name">{fileName || "Nenhum arquivo selecionado"}</span>
  </span>;
}

type Option = { value: string; label: ReactNode; disabled: boolean };
function optionText(value: ReactNode): string { return Children.toArray(value).map(child => typeof child === "string" || typeof child === "number" ? String(child) : isValidElement<{ children?: ReactNode }>(child) ? optionText(child.props.children) : "").join(""); }
function selectOptions(children: ReactNode, inheritedDisabled = false): Option[] {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement<{ children?: ReactNode; value?: string | number; disabled?: boolean }>(child)) return [];
    if (child.type === Fragment || child.type === "optgroup") return selectOptions(child.props.children, inheritedDisabled || Boolean(child.props.disabled));
    if (child.type !== "option") return [];
    return [{ value: String(child.props.value ?? optionText(child.props.children)), label: child.props.children, disabled: inheritedDisabled || Boolean(child.props.disabled) }];
  });
}

/** Native form serialization and validation stay in a hidden select; Base UI owns interaction. */
function SingleSelect({ ref, children, className, value, defaultValue, onChange, onInvalid, onBlur, id: givenId, name, form, required, disabled, autoComplete, autoFocus, title, style, ...props }: ComponentProps<"select">) {
  const generatedId = useId(), id = givenId ?? generatedId;
  const native = useRef<HTMLSelectElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const options = selectOptions(children);
  const initial = String(defaultValue ?? options.find(option => !option.disabled)?.value ?? "");
  const [selected, setSelected] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  const actual = value === undefined ? selected : String(value);
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  const captureTrigger = useCallback((node: HTMLButtonElement | null) => {
    trigger.current = node;
    if (node) setPortal(node.closest<HTMLElement>("[data-cp-theme],.cp-foundation-scope,dialog"));
  }, []);
  useEffect(() => {
    const control = native.current;
    if (!control) return;
    // Native reset runs after its event. Keep its option defaults aligned with
    // uncontrolled defaults or the current controlled value before that action.
    const resetValue = value === undefined ? initial : String(value);
    for (const option of control.options) option.defaultSelected = option.value === resetValue;
    control.value = actual;
  }, [actual, initial, value, children]);
  useEffect(() => {
    const ownerForm = native.current?.form;
    const reset = (event: Event) => queueMicrotask(() => {
      if (event.defaultPrevented) return;
      setInvalid(false);
      if (value === undefined) setSelected(initial);
      if (native.current) native.current.value = value === undefined ? initial : String(value);
    });
    ownerForm?.addEventListener("reset", reset);
    return () => ownerForm?.removeEventListener("reset", reset);
  }, [initial, value]);
  return <>

    <BaseSelect.Root value={actual} disabled={disabled} items={options} modal={false} onValueChange={next => {
      if (next === null || !native.current || next === actual) return;
      native.current.value = next;
      native.current.dispatchEvent(new Event("change", { bubbles: true }));
    }}>
      <BaseSelect.Trigger id={id} ref={captureTrigger} autoFocus={autoFocus} title={title} style={style} className={classes("cp-control-input cp-control-select", className)} aria-label={props["aria-label"]} aria-labelledby={props["aria-labelledby"]} aria-describedby={[props["aria-describedby"], invalid && id + "-error"].filter(Boolean).join(" ") || undefined} aria-invalid={invalid || props["aria-invalid"]} aria-required={required || undefined} onBlur={() => { if (native.current && onBlur) { const event = new FocusEvent("focusout", { bubbles: true }); native.current.dispatchEvent(event); } }}>
        <BaseSelect.Value /> <BaseSelect.Icon><ChevronDown size={16} aria-hidden="true" /></BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal container={portal}><BaseSelect.Positioner className="cp-control-select-positioner" sideOffset={6} align="start" alignItemWithTrigger={false} positionMethod="fixed"><BaseSelect.Popup className="cp-control-select-popup" data-guest-filter={id.startsWith("guest-") ? "" : undefined}><BaseSelect.List>
        {options.map((option, index) => <BaseSelect.Item key={option.value + ":" + index} value={option.value} disabled={option.disabled} className="cp-control-select-option"><BaseSelect.ItemText>{option.label}</BaseSelect.ItemText><BaseSelect.ItemIndicator><Check size={16} aria-hidden="true" /></BaseSelect.ItemIndicator></BaseSelect.Item>)}
      </BaseSelect.List></BaseSelect.Popup></BaseSelect.Positioner></BaseSelect.Portal>
    </BaseSelect.Root>
    <select {...props} ref={node => { native.current = node; assignRef(ref, node); }} id={id + "-native"} name={name} form={form} required={required} disabled={disabled} autoComplete={autoComplete} value={actual} className="cp-control-proxy" tabIndex={-1} aria-hidden="true" onBlur={onBlur} onChange={event => { setInvalid(false); if (value === undefined) setSelected(event.currentTarget.value); onChange?.(event); }} onInvalid={event => { event.preventDefault(); setInvalid(true); onInvalid?.(event); trigger.current?.focus(); }}>{children}</select>
    {invalid && <span id={id + "-error"} className="cp-control-error" role="alert">Escolha uma opção para continuar.</span>}
  </>;
}
export function ControlSelect(props: ComponentProps<"select">) {
  // No current screen uses a multi-row listbox. Preserve that browser contract for future callers.
  if (props.multiple || (props.size ?? 0) > 1) return <select {...props} className={classes("cp-control-input", props.className)} />;
  return <SingleSelect {...props} />;
}
