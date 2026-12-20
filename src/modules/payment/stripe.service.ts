import Stripe from "stripe";
import { env } from "../../config/env";
import { AppError } from "../../utils/AppError";

export type StripeCheckoutInput = {
  tranId: string;
  orderId: string;
  batchId: string;
  amount: number;
  cropName: string;
  title: string;
  buyerEmail: string;
};

let stripeClient: Stripe | null = null;

function getStripe(): Stripe {
  if (!env.STRIPE_SECRET_KEY) {
    throw new AppError(500, "Stripe is not configured on the server. Please contact support.");
  }
  if (!stripeClient) {
    stripeClient = new Stripe(env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
}

function clientBase(): string {
  return env.CLIENT_URL.replace(/\/$/, "");
}

/** Creates a Stripe Checkout Session and returns the hosted checkout URL. */
export async function createStripeCheckoutSession(input: StripeCheckoutInput): Promise<string> {
  const stripe = getStripe();
  const base = clientBase();

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: input.orderId,
    customer_email: input.buyerEmail,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "bdt",
          unit_amount: Math.round(input.amount * 100),
          product_data: {
            name: input.title || input.cropName,
            description: `KrishiHaat pre-order (${input.cropName})`,
          },
        },
      },
    ],
    metadata: {
      tranId: input.tranId,
      orderId: input.orderId,
      batchId: input.batchId,
    },
    payment_intent_data: {
      metadata: {
        tranId: input.tranId,
        orderId: input.orderId,
        batchId: input.batchId,
      },
    },
    success_url: `${base}/payment/success?session_id={CHECKOUT_SESSION_ID}&orderId=${encodeURIComponent(input.orderId)}&batchId=${encodeURIComponent(input.batchId)}&tranId=${encodeURIComponent(input.tranId)}`,
    cancel_url: `${base}/payment/cancel?orderId=${encodeURIComponent(input.orderId)}&batchId=${encodeURIComponent(input.batchId)}&tranId=${encodeURIComponent(input.tranId)}`,
  });

  if (!session.url) {
    throw new AppError(502, "Stripe checkout session could not be created. Please try again.");
  }
  return session.url;
}

export async function retrieveStripeCheckoutSession(sessionId: string): Promise<Stripe.Checkout.Session> {
  const stripe = getStripe();
  return stripe.checkout.sessions.retrieve(sessionId);
}

export function constructStripeWebhookEvent(payload: Buffer, signature: string): Stripe.Event {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError(500, "Stripe webhook secret is not configured on the server.");
  }
  const stripe = getStripe();
  return stripe.webhooks.constructEvent(payload, signature, env.STRIPE_WEBHOOK_SECRET);
}
