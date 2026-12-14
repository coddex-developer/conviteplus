import {z} from "zod";
export const articleSchema=z.object({
 slug:z.string().trim().max(90).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
 title:z.string().trim().min(3).max(120),
 summary:z.string().trim().min(10).max(250),
 category:z.enum(["organizadores","estudio","publicacao","convidados","financeiro","conta","aplicativo","problemas","perguntas"]),
 body:z.string().trim().min(10).max(18000),
 keywords:z.string().trim().max(300).optional(),
 featured:z.boolean().optional(),
 sortOrder:z.number().int().min(0).max(9999).optional(),
 state:z.enum(["draft","published","archived"]),
}).strict();
export type ArticleInput=z.infer<typeof articleSchema>;
