import Stripe from "stripe";
let stripe;
export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return (stripe ||= new Stripe(process.env.STRIPE_SECRET_KEY));
}
export const currency = () => (process.env.STRIPE_CURRENCY || "usd").toLowerCase();
export const mockPaymentsAllowed = () =>
  process.env.ALLOW_MOCK_PAYMENTS === "true" && process.env.NODE_ENV !== "production";
