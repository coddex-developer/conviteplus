
import mongoose, { type Model } from "mongoose";
import type { HelpArticle } from "@/lib/help-articles";

const schema = new mongoose.Schema<HelpArticle>({
  slug: { type: String, required: true, unique: true },
  title: { type: String, required: true },
  summary: { type: String, required: true },
  category: { type: String, enum: ["organizadores", "convidados", "perguntas"], required: true },
  body: { type: String, required: true },
  state: { type: String, enum: ["draft", "published", "archived"], required: true },
}, { timestamps: true });

const HelpArticleDB = (mongoose.models.HelpArticleDB as Model<HelpArticle> | undefined)
  ?? mongoose.model<HelpArticle>("HelpArticleDB", schema);
export default HelpArticleDB;
