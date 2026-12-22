import type { Metadata } from "next";
import { resolveInvitation } from "@/lib/individual-invitations";
import { confirmationDeadlinePassed } from "@/lib/invitation-visibility";
import { isEventPublicationActive } from "@/lib/billing";
import { isBundledEventCover } from "@/lib/cloudinary-upload-policy";
import { publicSiteOrigin } from "@/lib/public-site-seo";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function coverUrl(image: string) {
  if (isBundledEventCover(image)) {
    return new URL(image, publicSiteOrigin() ?? "https://conviteplus.online").href;
  }
  const url = new URL(image);
  return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
}

export async function invitationMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ id }, { token }] = await Promise.all([params, searchParams]);
  const fallback: Metadata = { title: "Convite digital", robots: { index: false, follow: false } };
  try {
    if (typeof token !== "string" || !(await resolveInvitation(id, token))) return fallback;
    await dbConnect();
    const event = await EventDB.findOne({
      _id: id, published: true, archivedAt: null, ticketingMode: { $ne: true },
    }).select("organizationId billingGrant published rsvpDeadline image eventName").lean();
    if (!event || !event.image || !(await isEventPublicationActive(event)) ||
        confirmationDeadlinePassed(event.rsvpDeadline)) return fallback;

    const cover = coverUrl(event.image);
    if (!cover) return fallback;
    const title = event.eventName;
    const description = "Você recebeu um convite especial! Abra para ver os detalhes e confirmar sua presença.";
    return {
      ...fallback, title, description,
      icons: { icon: cover, shortcut: cover, apple: cover },
      openGraph: { type: "website", title, description, images: [{ url: cover, alt: title }] },
      twitter: { card: "summary_large_image", title, description, images: [cover] },
    };
  } catch {
    // Preview failures must not interrupt the invitation or expose private data.
    return fallback;
  }
}
