import crypto from "crypto";
import { Request } from "express";
import {
  generateNewLicenseKey,
  LicenseProvider,
  LicenseRecord,
  LicenseTier,
} from "./licenseService.ts";
import { getPlanDefaults } from "../shared/licensePlans.ts";

export interface WebhookProcessResult {
  statusCode: number;
  success: boolean;
  ignored?: boolean;
  message: string;
  provider: LicenseProvider;
  license?: LicenseRecord;
  delivery?: {
    whatsappSent: boolean;
    emailSent: boolean;
    details: string[];
  };
}

function safeTimingEqual(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr, "utf-8");
  const b = Buffer.from(bStr, "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Determine SaaS License Tier & Duration automatically from purchased product name or price:
 * 1. Uji Coba (trial)  : Gratis, 2 judul, 14 hari (2 minggu), tanpa ekspor/download
 * 2. Reguler (reguler) : Rp 99.000, 7 judul, 180 hari (6 bulan), semua fitur
 * 3. VIP (vip)         : Rp 199.000, 20 judul, 365 hari (1 tahun), semua fitur
 */
export function inferTierFromProduct(
  productName?: string,
  amount?: number
): { tier: LicenseTier; durationDays: number | null } {
  const name = (productName || "").toLowerCase();

  if (
    /\btrial\b/.test(name) ||
    name.includes("uji coba") ||
    name.includes("ujicoba") ||
    name.includes("gratis") ||
    name.includes("2 minggu") ||
    name.includes("14 hari") ||
    name.includes("2 judul") ||
    name.includes("1 minggu") ||
    name.includes("7 hari") ||
    amount === 0
  ) {
    return { tier: "trial", durationDays: 14 };
  }

  if (
    /\bvip\b/.test(name) ||
    name.includes("20 judul") ||
    name.includes("12 judul") ||
    name.includes("1 tahun") ||
    name.includes("tahunan")
  ) {
    return { tier: "vip", durationDays: 365 };
  }

  if (
    /\b(reguler|regular)\b/.test(name) ||
    name.includes("7 judul") ||
    name.includes("5 judul") ||
    name.includes("6 bulan") ||
    name.includes("1 semester")
  ) {
    return { tier: "reguler", durationDays: 180 };
  }

  if (/\b(campus|kampus|lab|tim|team)\b/.test(name) || name.includes("5 laptop")) {
    return { tier: "campus", durationDays: null };
  }

  if (/\b(duo|couple)\b/.test(name) || name.includes("2 laptop")) {
    return { tier: "duo", durationDays: null };
  }

  // Price-based detection aligned with SaaS pricing tiers (Rp 99.000 & Rp 199.000)
  if (typeof amount === "number" && amount >= 175000) {
    return { tier: "vip", durationDays: 365 };
  }
  if (typeof amount === "number" && amount >= 75000) {
    return { tier: "reguler", durationDays: 180 };
  }

  return { tier: "reguler", durationDays: 180 };
}

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Auto-deliver License Key to buyer via WhatsApp (Fonnte) and/or Email (Resend)
 * Runs entirely server-side so notification API tokens are never exposed to clients.
 */
export async function dispatchLicenseToBuyer(params: {
  license: LicenseRecord;
  productName?: string;
  provider: LicenseProvider;
}): Promise<{ whatsappSent: boolean; emailSent: boolean; details: string[] }> {
  const details: string[] = [];
  let whatsappSent = false;
  let emailSent = false;

  const { license, productName, provider } = params;
  const plan = getPlanDefaults(license.tier);
  const maxProjects = license.maxProjects ?? plan.maxProjects;
  const allowExport = license.allowExport ?? plan.allowExport;
  const fonnteToken = process.env.FONNTE_TOKEN?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const resendFrom =
    process.env.RESEND_FROM_EMAIL?.trim() || "Asisten Skripsi <lisensi@domain-anda.com>";

  const waMessage = [
    `*TERIMA KASIH — LISENSI RESMI ASISTEN SKRIPSI*`,
    ``,
    `Halo *${license.ownerName}*, pembayaran Anda melalui *${provider.toUpperCase()}* telah kami terima.`,
    productName ? `Produk: ${productName}` : "",
    ``,
    `*KODE LISENSI ANDA:*`,
    `\`${license.licenseKey}\``,
    ``,
    `Paket: *${plan.name.toUpperCase()}*`,
    `Kuota Judul Skripsi: *Maksimal ${maxProjects} Judul*`,
    `Ekspor (.docx / PDF / Backup): *${allowExport ? "Semua Fitur Aktif" : "Terkunci (Khusus Reguler/VIP)"}*`,
    `Masa Berlaku: ${
      license.expiresAt
        ? `Aktif s.d. ${new Date(license.expiresAt).toLocaleDateString("id-ID")}`
        : "Seumur Hidup (Lifetime)"
    }`,
    ``,
    `Cara Aktivasi:`,
    `1. Buka web aplikasi Asisten Skripsi dan masuk dengan Gmail Anda`,
    `2. Jika Gmail sama dengan email checkout, paket aktif otomatis. Atau buka tab *Tautkan Kode Lisensi* lalu tempel Kode Lisensi di atas`,
    `3. Mulai susun naskah BAB I–V sesuai standar akademik baku.`,
  ]
    .filter(Boolean)
    .join("\n");

  if (fonnteToken && license.ownerPhone) {
    try {
      const formBody = new URLSearchParams({
        target: license.ownerPhone,
        message: waMessage,
      });
      const res = await fetch("https://api.fonnte.com/send", {
        method: "POST",
        headers: {
          Authorization: fonnteToken,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: formBody.toString(),
      });
      if (res.ok) {
        whatsappSent = true;
        details.push(`WhatsApp terkirim ke ${license.ownerPhone}`);
      } else {
        details.push(`Fonnte WA HTTP ${res.status}`);
      }
    } catch (err: any) {
      details.push(`Fonnte WA gagal: ${err?.message || "network error"}`);
    }
  } else {
    details.push(
      fonnteToken
        ? "Nomor WA pembeli tidak tersedia di payload"
        : "FONNTE_TOKEN belum diisi (pengiriman WA dilewati)"
    );
  }

  if (resendKey && license.ownerEmail && !license.ownerEmail.endsWith("@noemail.local")) {
    try {
      const safeName = escapeHtml(license.ownerName);
      const safeProvider = escapeHtml(provider.toUpperCase());
      const safeKey = escapeHtml(license.licenseKey);
      const safePlanName = escapeHtml(plan.name);
      const htmlBody = `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #1e293b;">
          <h2 style="color: #065f46;">Lisensi Resmi Asisten Skripsi Anda Siap Digunakan</h2>
          <p>Halo <strong>${safeName}</strong>,</p>
          <p>Pembayaran Anda via <strong>${safeProvider}</strong> telah terkonfirmasi otomatis.</p>
          <div style="background: #ecfdf5; border: 1px solid #a7f3d0; padding: 16px; border-radius: 10px; margin: 16px 0;">
            <div style="font-size: 12px; color: #065f46; font-weight: bold;">KODE LISENSI RESMI:</div>
            <div style="font-size: 18px; font-family: monospace; font-weight: bold; color: #022c22; margin-top: 6px; word-break: break-all;">
              ${safeKey}
            </div>
            <div style="font-size: 12px; color: #047857; margin-top: 8px;">
              Paket: ${safePlanName} · Maksimal ${maxProjects} Judul Skripsi · ${
        allowExport ? "Semua Fitur Aktif" : "Tanpa Ekspor/Download"
      }
            </div>
          </div>
          <p style="font-size: 13px; line-height: 1.5;">
            Buka web Asisten Skripsi dan masuk dengan Gmail Anda, lalu tempel kode di atas pada menu <strong>Tautkan Kode Lisensi</strong> jika belum aktif otomatis.
          </p>
        </div>
      `;

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: resendFrom,
          to: [license.ownerEmail],
          subject: `Kode Lisensi Asisten Skripsi (${plan.name}): ${license.licenseKey}`,
          html: htmlBody,
        }),
      });
      if (res.ok) {
        emailSent = true;
        details.push(`Email terkirim ke ${license.ownerEmail}`);
      } else {
        details.push(`Resend Email HTTP ${res.status}`);
      }
    } catch (err: any) {
      details.push(`Resend Email gagal: ${err?.message || "network error"}`);
    }
  } else {
    details.push(
      resendKey
        ? "Email pembeli tidak valid"
        : "RESEND_API_KEY belum diisi (pengiriman Email dilewati)"
    );
  }

  return { whatsappSent, emailSent, details };
}

/**
 * 1. MAYAR.ID WEBHOOK HANDLER
 * Verifies MAYAR_WEBHOOK_TOKEN and handles `payment.received` events.
 */
export async function handleMayarWebhook(
  req: Request,
  options?: { bypassSignatureCheck?: boolean }
): Promise<WebhookProcessResult> {
  const configuredToken = process.env.MAYAR_WEBHOOK_TOKEN?.trim();

  if (!options?.bypassSignatureCheck) {
    if (!configuredToken) {
      return {
        statusCode: 503,
        success: false,
        provider: "mayar",
        message: "MAYAR_WEBHOOK_TOKEN belum dikonfigurasi di server (.env).",
      };
    }

    const authHeader = String(req.headers["authorization"] || "");
    const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const providedToken = String(
      req.headers["x-callback-token"] ||
        req.headers["x-mayar-token"] ||
        bearerToken ||
        req.query?.token ||
        ""
    ).trim();

    if (!providedToken || !safeTimingEqual(providedToken, configuredToken)) {
      return {
        statusCode: 401,
        success: false,
        provider: "mayar",
        message: "Token webhook Mayar.id tidak valid.",
      };
    }
  }

  const body = req.body || {};
  const event = String(body.event || "").toLowerCase();
  const data = body.data || body;

  const status = String(data.status || "").toUpperCase();
  const isPaidEvent =
    event === "payment.received" ||
    (!event && ["SUCCESS", "PAID", "SETTLED"].includes(status));

  if (!isPaidEvent) {
    return {
      statusCode: 200,
      success: true,
      ignored: true,
      provider: "mayar",
      message: `Event Mayar '${event || status || "unknown"}' diabaikan (bukan pembayaran berhasil).`,
    };
  }

  const externalOrderId = String(data.transactionId || data.id || "").trim();
  const ownerName = String(data.customerName || "Pembeli Mayar").trim();
  const ownerEmail = String(
    data.customerEmail || `mayar-${externalOrderId || Date.now()}@noemail.local`
  ).trim();
  const ownerPhone = data.customerMobile ? String(data.customerMobile).trim() : undefined;
  const productName = String(data.productName || "Asisten Skripsi").trim();
  const amount = typeof data.amount === "number" ? data.amount : Number(data.amount) || undefined;

  const { tier, durationDays } = inferTierFromProduct(productName, amount);

  const license = generateNewLicenseKey({
    ownerName,
    ownerEmail,
    ownerPhone,
    tier,
    durationDays,
    provider: "mayar",
    externalOrderId: externalOrderId || undefined,
    notes: `Auto-issued via Mayar.id (${productName})`,
  });

  const delivery = await dispatchLicenseToBuyer({
    license,
    productName,
    provider: "mayar",
  });

  return {
    statusCode: 200,
    success: true,
    provider: "mayar",
    message: `Lisensi ${license.licenseKey} diterbitkan otomatis dari webhook Mayar.id.`,
    license,
    delivery,
  };
}

/**
 * 2. LYNK.ID WEBHOOK HANDLER
 * Verifies SHA256(grandTotal + refId + message_id + LYNK_MERCHANT_KEY)
 */
export async function handleLynkWebhook(
  req: Request,
  options?: { bypassSignatureCheck?: boolean }
): Promise<WebhookProcessResult> {
  const merchantKey = process.env.LYNK_MERCHANT_KEY?.trim();
  const body = req.body || {};
  const data = body.data || {};
  const messageId = String(data.message_id || "");
  const messageData = data.message_data || {};
  const refId = String(messageData.refId || "");
  const grandTotal = messageData?.totals?.grandTotal ?? "";

  if (!options?.bypassSignatureCheck) {
    if (!merchantKey) {
      return {
        statusCode: 503,
        success: false,
        provider: "lynk",
        message: "LYNK_MERCHANT_KEY belum dikonfigurasi di server (.env).",
      };
    }

    const providedSig = String(
      req.headers["x-lynk-signature"] || req.headers["x-signature"] || ""
    )
      .trim()
      .toLowerCase();

    const expectedSig = crypto
      .createHash("sha256")
      .update(`${grandTotal}${refId}${messageId}${merchantKey}`)
      .digest("hex")
      .toLowerCase();

    if (!providedSig || !safeTimingEqual(providedSig, expectedSig)) {
      return {
        statusCode: 401,
        success: false,
        provider: "lynk",
        message: "Signature SHA-256 Lynk.id tidak valid.",
      };
    }
  }

  const event = String(body.event || "payment.received").toLowerCase();
  if (event !== "payment.received" && event !== "transaction.success") {
    return {
      statusCode: 200,
      success: true,
      ignored: true,
      provider: "lynk",
      message: `Event Lynk.id '${event}' diabaikan.`,
    };
  }

  const customer = messageData.customer || {};
  const items = Array.isArray(messageData.items) ? messageData.items : [];
  const productName = String(items[0]?.title || "Asisten Skripsi").trim();
  const amount = typeof grandTotal === "number" ? grandTotal : Number(grandTotal) || undefined;
  const externalOrderId = refId || messageId;

  const ownerName = String(customer.name || "Pembeli Lynk.id").trim();
  const ownerEmail = String(
    customer.email || `lynk-${externalOrderId || Date.now()}@noemail.local`
  ).trim();
  const ownerPhone = customer.phone ? String(customer.phone).trim() : undefined;

  const { tier, durationDays } = inferTierFromProduct(productName, amount);

  const license = generateNewLicenseKey({
    ownerName,
    ownerEmail,
    ownerPhone,
    tier,
    durationDays,
    provider: "lynk",
    externalOrderId: externalOrderId || undefined,
    notes: `Auto-issued via Lynk.id (${productName})`,
  });

  const delivery = await dispatchLicenseToBuyer({
    license,
    productName,
    provider: "lynk",
  });

  return {
    statusCode: 200,
    success: true,
    provider: "lynk",
    message: `Lisensi ${license.licenseKey} diterbitkan otomatis dari webhook Lynk.id.`,
    license,
    delivery,
  };
}

/**
 * 3. SCALEV.ID WEBHOOK HANDLER (API v3)
 * Verifies X-Scalev-Hmac-Sha256 Base64 HMAC against raw request body.
 */
export async function handleScalevWebhook(
  req: Request,
  options?: { bypassSignatureCheck?: boolean }
): Promise<WebhookProcessResult> {
  const webhookSecret = process.env.SCALEV_WEBHOOK_SECRET?.trim();

  if (!options?.bypassSignatureCheck) {
    if (!webhookSecret) {
      return {
        statusCode: 503,
        success: false,
        provider: "scalev",
        message: "SCALEV_WEBHOOK_SECRET belum dikonfigurasi di server (.env).",
      };
    }

    const providedHmac = String(req.headers["x-scalev-hmac-sha256"] || "").trim();
    const rawBody: Buffer =
      (req as any).rawBody instanceof Buffer
        ? (req as any).rawBody
        : Buffer.from(JSON.stringify(req.body || {}), "utf-8");

    const expectedHmac = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("base64");

    if (!providedHmac || !safeTimingEqual(providedHmac, expectedHmac)) {
      return {
        statusCode: 401,
        success: false,
        provider: "scalev",
        message: "Signature X-Scalev-Hmac-Sha256 tidak valid.",
      };
    }
  }

  const body = req.body || {};
  const event = String(body.event || "").toLowerCase();
  const data = body.data || body;

  const paymentStatus = String(data.payment_status || data.status || "").toLowerCase();
  const isPaid =
    event === "payment.received" ||
    (event === "order.payment_status_changed" &&
      ["paid", "settled", "completed"].includes(paymentStatus)) ||
    (!event && ["paid", "settled", "completed"].includes(paymentStatus));

  if (!isPaid) {
    return {
      statusCode: 200,
      success: true,
      ignored: true,
      provider: "scalev",
      message: `Event Scalev '${event || paymentStatus || "unknown"}' diabaikan (belum lunas).`,
    };
  }

  const dest = data.destination_address || {};
  const orderlines = Array.isArray(data.orderlines) ? data.orderlines : [];
  const firstItem = orderlines[0] || {};
  const productName = String(
    firstItem.product_name ||
      firstItem.product?.name ||
      firstItem.variant_name ||
      firstItem.slug ||
      data.product_name ||
      data.slug ||
      "Asisten Skripsi"
  ).trim();
  const externalOrderId = String(data.order_id || data.id || "").trim();
  const amount =
    Number(data.grand_total || data.gross_revenue || data.net_revenue) || undefined;

  const ownerName = String(data.customer_name || dest.name || "Pembeli Scalev").trim();
  const ownerEmail = String(
    data.customer_email || dest.email || `scalev-${externalOrderId || Date.now()}@noemail.local`
  ).trim();
  const ownerPhone =
    data.customer_phone || dest.phone
      ? String(data.customer_phone || dest.phone).trim()
      : undefined;

  const { tier, durationDays } = inferTierFromProduct(productName, amount);

  const license = generateNewLicenseKey({
    ownerName,
    ownerEmail,
    ownerPhone,
    tier,
    durationDays,
    provider: "scalev",
    externalOrderId: externalOrderId || undefined,
    notes: `Auto-issued via Scalev (${productName})`,
  });

  const delivery = await dispatchLicenseToBuyer({
    license,
    productName,
    provider: "scalev",
  });

  return {
    statusCode: 200,
    success: true,
    provider: "scalev",
    message: `Lisensi ${license.licenseKey} diterbitkan otomatis dari webhook Scalev.`,
    license,
    delivery,
  };
}

/**
 * Seller Admin Simulator for testing Mayar / Lynk / Scalev auto-fulfillment safely
 */
export async function runWebhookSimulation(params: {
  provider: "mayar" | "lynk" | "scalev";
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  productName: string;
}): Promise<WebhookProcessResult> {
  const orderId = `SIM-${params.provider.toUpperCase()}-${Date.now()}`;

  if (params.provider === "mayar") {
    const mockReq = {
      headers: {},
      query: {},
      body: {
        event: "payment.received",
        data: {
          id: orderId,
          transactionId: orderId,
          status: "SUCCESS",
          amount: 99000,
          customerName: params.buyerName,
          customerEmail: params.buyerEmail,
          customerMobile: params.buyerPhone || "",
          productName: params.productName,
        },
      },
    } as unknown as Request;
    return handleMayarWebhook(mockReq, { bypassSignatureCheck: true });
  }

  if (params.provider === "lynk") {
    const mockReq = {
      headers: {},
      query: {},
      body: {
        event: "payment.received",
        data: {
          message_id: `MSG-${Date.now()}`,
          message_data: {
            refId: orderId,
            totals: { grandTotal: 99000 },
            customer: {
              name: params.buyerName,
              email: params.buyerEmail,
              phone: params.buyerPhone || "",
            },
            items: [{ title: params.productName, price: 99000, qty: 1 }],
          },
        },
      },
    } as unknown as Request;
    return handleLynkWebhook(mockReq, { bypassSignatureCheck: true });
  }

  const isVipProduct = /\bvip\b/i.test(params.productName || "");
  const simAmount = isVipProduct ? 199000 : 99000;

  const mockReq = {
    headers: {},
    query: {},
    body: {
      event: "order.payment_status_changed",
      data: {
        order_id: orderId,
        payment_status: "paid",
        gross_revenue: simAmount,
        customer_name: params.buyerName,
        customer_email: params.buyerEmail,
        customer_phone: params.buyerPhone || "",
        orderlines: [{ product_name: params.productName }],
      },
    },
  } as unknown as Request;
  return handleScalevWebhook(mockReq, { bypassSignatureCheck: true });
}
