
import mongoose, { type Model } from "mongoose";
import type { HelpArticle } from "@/lib/help-articles";

const schema = new mongoose.Schema<HelpArticle>({
  slug: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  summary: { type: String, required: true },
  category: { type: String, enum: ["organizadores", "estudio", "publicacao", "convidados", "financeiro", "conta", "aplicativo", "problemas", "perguntas"], required: true },
  body: { type: String, required: true },
  keywords: { type: String, default: "" },
  featured: { type: Boolean, default: false },
  sortOrder: { type: Number, default: 100 },
  state: { type: String, enum: ["draft", "published", "archived"], required: true },
}, { timestamps: true });

const HelpArticleDB = (mongoose.models.HelpArticleDB as Model<HelpArticle> | undefined)
  ?? mongoose.model<HelpArticle>("HelpArticleDB", schema);
export default HelpArticleDB;
