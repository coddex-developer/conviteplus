
import { initialHelpArticles, type HelpArticle } from "@/lib/help-articles";
import dbConnect from "@/lib/mongodb";
import HelpArticleDB from "@/models/HelpArticleDB";

function fromDocument({slug,title,summary,category,body,state,keywords,featured,sortOrder,updatedAt}: Omit<HelpArticle,"updatedAt"> & {updatedAt?: unknown}): HelpArticle {
  const date=updatedAt instanceof Date?updatedAt.toISOString():typeof updatedAt==="string"?updatedAt:undefined;
  return {slug,title,summary,category,body,state,keywords,featured,sortOrder,updatedAt:date};
}

export async function readHelpArticles() {
  await dbConnect();
  const saved = await HelpArticleDB.find().sort({ slug: 1 }).lean();
  const articles = new Map(initialHelpArticles.map((article) => [article.slug, article]));
  saved.forEach((article) => articles.set(article.slug, fromDocument(article)));
  return [...articles.values()].sort((a,b)=>(a.sortOrder??100)-(b.sortOrder??100)||a.title.localeCompare(b.title,"pt-BR"));
}

export async function readPublishedArticle(slug: string) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 90) return null;
  await dbConnect();
  const saved = await HelpArticleDB.findOne({ slug }).lean();
  const article = saved ?? initialHelpArticles.find((item) => item.slug === slug);
  return article?.state === "published" ? fromDocument(article) : null;
}
