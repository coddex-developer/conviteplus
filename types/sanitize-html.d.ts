declare module "sanitize-html" {
  export default function sanitizeHtml(html:string, options?: {
    allowedTags?: string[];
    allowedAttributes?: Record<string,string[]>;
    allowedSchemes?: string[];
    allowedSchemesByTag?: Record<string,string[]>;
    allowProtocolRelative?: boolean;
    allowedStyles?: Record<string,Record<string,RegExp[]>>;
  }): string;
}
