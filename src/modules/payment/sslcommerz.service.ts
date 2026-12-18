import { env } from "../../config/env";
import { AppError } from "../../utils/AppError";

type InitPaymentInput = {
  tranId: string;
  amount: number;
  title: string;
  cropName: string;
  category: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  deliveryAddress: string;
  deliveryDistrict: string;
};

export type ValidatedPayment = {
  status: string;
  tranId: string;
  amount: number;
  currency: string;
  cardType?: string;
  valId?: string;
};

function gatewayUrls() {
  const isLive = env.SSLCOMMERZ_IS_LIVE === "true";
  return {
    init:
      env.SSLCOMMERZ_INIT_URL ||
      (isLive
        ? "https://sslcommerz.com/gwprocess/v4/api.php"
        : "https://sandbox.sslcommerz.com/gwprocess/v4/api.php"),
    validation:
      env.SSLCOMMERZ_VALIDATION_URL ||
      (isLive
        ? "https://sslcommerz.com/validator/api/validationserverAPI.php"
        : "https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php"),
  };
}

function requireCredentials() {
  if (!env.SSLCOMMERZ_STORE_ID || !env.SSLCOMMERZ_STORE_PASSWORD) {
    throw new AppError(
      500,
      "SSLCommerz is not configured on the server. Please contact support.",
    );
  }
  return {
    storeId: env.SSLCOMMERZ_STORE_ID,
    storePassword: env.SSLCOMMERZ_STORE_PASSWORD,
  };
}

type InitResponse = {
  status?: string;
  GatewayPageURL?: string;
  failedreason?: string;
};

type ValidationResponse = {
  status?: string;
  tran_id?: string;
  amount?: string | number;
  currency?: string;
  card_type?: string;
  val_id?: string;
};

function callbackUrls() {
  const base = env.SERVER_URL.replace(/\/$/, "");
  return {
    success: `${base}/api/payment/success`,
    fail: `${base}/api/payment/fail`,
    cancel: `${base}/api/payment/cancel`,
    ipn: `${base}/api/payment/ipn`,
  };
}

/** Creates a pending payment session and returns the hosted gateway URL. */
export async function initSslPayment(input: InitPaymentInput): Promise<string> {
  const { storeId, storePassword } = requireCredentials();
  const callbacks = callbackUrls();

  const form = new URLSearchParams({
    store_id: storeId,
    store_passwd: storePassword,
    total_amount: input.amount.toFixed(2),
    currency: "BDT",
    tran_id: input.tranId,
    success_url: callbacks.success,
    fail_url: callbacks.fail,
    cancel_url: callbacks.cancel,
    ipn_url: callbacks.ipn,
    emi_option: "0",
    cus_name: input.buyerName,
    cus_email: input.buyerEmail,
    cus_add1: input.deliveryAddress,
    cus_city: input.deliveryDistrict,
    cus_country: "Bangladesh",
    cus_phone: input.buyerPhone,
    shipping_method: "NO_SHIPPING",
    product_name: input.cropName,
    product_category: input.category || "Agriculture",
    product_profile: "general",
    num_item: "1",
    item_name: input.title,
    item_category: input.cropName,
  });

  let result: InitResponse | null = null;

  try {
    const response = await fetch(gatewayUrls().init, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    result = (await response.json().catch(() => null)) as InitResponse | null;
  } catch {
    throw new AppError(502, "Payment gateway is unavailable. Please try again.");
  }

  if (!result || result.status !== "SUCCESS" || !result.GatewayPageURL) {
    throw new AppError(
      502,
      result?.failedreason || "Payment gateway initialization failed. Please try again.",
    );
  }

  return result.GatewayPageURL;
}

/**
 * Validates a success callback with SSLCommerz's server-side validation API.
 * Returns null when the gateway cannot confirm the transaction.
 */
export async function validateSslPayment(
  valId: string,
): Promise<ValidatedPayment | null> {
  const { storeId, storePassword } = requireCredentials();
  const form = new URLSearchParams({
    val_id: valId,
    store_id: storeId,
    store_passwd: storePassword,
    format: "json",
  });

  let result: ValidationResponse | null = null;

  try {
    const response = await fetch(gatewayUrls().validation, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    if (!response.ok) return null;
    result = (await response.json().catch(() => null)) as ValidationResponse | null;
  } catch {
    return null;
  }

  if (
    !result ||
    !["VALID", "VALIDATED"].includes(String(result.status).toUpperCase()) ||
    !result.tran_id
  ) {
    return null;
  }

  return {
    status: "VALID",
    tranId: String(result.tran_id),
    amount: Number(result.amount),
    currency: String(result.currency || "BDT").toUpperCase(),
    cardType: result.card_type ? String(result.card_type) : undefined,
    valId: result.val_id ? String(result.val_id) : valId,
  };
}
