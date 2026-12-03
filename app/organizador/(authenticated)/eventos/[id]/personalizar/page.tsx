import { redirect } from "next/navigation";

// Redirect intencional: links antigos do editor secundário levam ao Studio de cinco etapas.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/organizador/eventos/${encodeURIComponent(id)}/editar`);
}
