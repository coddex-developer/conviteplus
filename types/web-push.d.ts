declare module "web-push" {
  export type PushSubscription = {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    expirationTime?: number | null;
  };
  export type VapidDetails = { subject: string; publicKey: string; privateKey: string };
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
  export function sendNotification(subscription: PushSubscription, payload: string, options: {
    vapidDetails: VapidDetails;
    timeout?: number;
    TTL?: number;
    urgency?: "very-low" | "low" | "normal" | "high";
    topic?: string;
  }): Promise<{ statusCode: number; body: string; headers: Record<string, string> }>;
}
