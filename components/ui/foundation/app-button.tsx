"use client";
import {cva,type VariantProps} from "class-variance-authority";
import type {ComponentProps} from "react";
import {LoaderCircle} from "lucide-react";
import styles from "./foundation-styles";
import {ControlButton} from "../controls";

const variants=cva(styles.button,{variants:{variant:{primary:styles.primary,secondary:styles.secondary,destructive:styles.destructive}},defaultVariants:{variant:"primary"}});
export function AppButton({variant,loading=false,disabled,children,className,type="button",...props}:ComponentProps<"button">&VariantProps<typeof variants>&{loading?:boolean}){
 return <ControlButton {...props} type={type} className={variants({variant,className})} disabled={disabled||loading} aria-busy={loading||undefined}>
  {loading&&<LoaderCircle aria-hidden="true" size={16}/>}
  {children}
 </ControlButton>;
}
