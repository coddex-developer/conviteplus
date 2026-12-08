export const THEME_COOKIE="cp_ui_catalog_theme";
export const themes=["system","light","dark"] as const;
export type AppTheme=(typeof themes)[number];
export function parseTheme(value:unknown):AppTheme{
 return value==="light"||value==="dark"||value==="system"?value:"system";
}
// This preference is deliberately scoped to the catalog, not a global app
// or authentication cookie. The server validates it before using it.
export function themeCookie(value:AppTheme,secure:boolean){
 return THEME_COOKIE+"="+parseTheme(value)+"; Path=/dev/ui; Max-Age=31536000; SameSite=Lax"+(secure?"; Secure":"");
}
