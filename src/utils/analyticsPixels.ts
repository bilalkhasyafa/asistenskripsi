/**
 * Strict, validated Meta (Facebook) Pixel & Google Pixel (GA4 + Google Ads gtag.js) loader and event tracker.
 * Public tracking IDs are read from VITE_* environment variables and validated against strict allowlist regexes
 * before any script tag is injected into document.head.
 */

declare global {
  interface Window {
    fbq?: ((...args: any[]) => void) & {
      callMethod?: (...args: any[]) => void;
      queue?: any[];
      loaded?: boolean;
      version?: string;
      push?: (...args: any[]) => void;
    };
    _fbq?: any;
    dataLayer?: any[];
    gtag?: (...args: any[]) => void;
  }
}

const META_PIXEL_REGEX = /^\d{8,24}$/;
const GA_ID_REGEX = /^G-[A-Z0-9]{6,20}$/i;
const GOOGLE_ADS_REGEX = /^AW-[A-Z0-9]{6,20}$/i;
const ADS_LABEL_REGEX = /^[A-Za-z0-9_-]{4,40}$/;
const SITE_VERIFICATION_REGEX = /^[A-Za-z0-9_-]{16,100}$/;

let pixelsInitialized = false;

function getEnvVar(key: string): string {
  try {
    return String((import.meta as any)?.env?.[key] || "").trim();
  } catch {
    return "";
  }
}

export function getConfiguredTrackingIds(): {
  metaPixelId: string;
  gaMeasurementId: string;
  googleAdsId: string;
  googleAdsConversionLabel: string;
  googleSiteVerification: string;
} {
  const rawMeta = getEnvVar("VITE_META_PIXEL_ID");
  const rawGa = getEnvVar("VITE_GA_MEASUREMENT_ID").toUpperCase();
  const rawAds = getEnvVar("VITE_GOOGLE_ADS_ID").toUpperCase();
  const rawLabel = getEnvVar("VITE_GOOGLE_ADS_CONVERSION_LABEL");
  const rawVerify = getEnvVar("VITE_GOOGLE_SITE_VERIFICATION");

  return {
    metaPixelId: META_PIXEL_REGEX.test(rawMeta) ? rawMeta : "",
    gaMeasurementId: GA_ID_REGEX.test(rawGa) ? rawGa : "",
    googleAdsId: GOOGLE_ADS_REGEX.test(rawAds) ? rawAds : "",
    googleAdsConversionLabel: ADS_LABEL_REGEX.test(rawLabel) ? rawLabel : "",
    googleSiteVerification: SITE_VERIFICATION_REGEX.test(rawVerify) ? rawVerify : "",
  };
}

function injectMetaPixel(pixelId: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (!META_PIXEL_REGEX.test(pixelId)) return;
  if (window.fbq) return;

  const fbqFn: any = function (...args: any[]) {
    if (fbqFn.callMethod) {
      fbqFn.callMethod.apply(fbqFn, args);
    } else {
      fbqFn.queue.push(args);
    }
  };
  if (!window._fbq) window._fbq = fbqFn;
  fbqFn.push = fbqFn;
  fbqFn.loaded = true;
  fbqFn.version = "2.0";
  fbqFn.queue = [];
  window.fbq = fbqFn;

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);

  fbqFn("init", pixelId);
  fbqFn("track", "PageView");
}

function injectGoogleTag(gaMeasurementId: string, googleAdsId: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const primaryId = gaMeasurementId || googleAdsId;
  if (!primaryId) return;
  if (window.gtag) return;

  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryId)}`;
  document.head.appendChild(script);

  window.gtag("js", new Date());
  if (gaMeasurementId) {
    window.gtag("config", gaMeasurementId, { send_page_view: true });
  }
  if (googleAdsId) {
    window.gtag("config", googleAdsId);
  }
}

function injectGoogleSiteVerification(token: string): void {
  if (typeof document === "undefined" || !SITE_VERIFICATION_REGEX.test(token)) return;
  if (document.querySelector('meta[name="google-site-verification"]')) return;
  const meta = document.createElement("meta");
  meta.name = "google-site-verification";
  meta.content = token;
  document.head.appendChild(meta);
}

/**
 * Initialize Meta Pixel, Google Analytics 4 / Google Ads Pixel, and Search Console verification once.
 */
export function initTrackingPixels(): void {
  if (pixelsInitialized || typeof window === "undefined") return;
  pixelsInitialized = true;

  const {
    metaPixelId,
    gaMeasurementId,
    googleAdsId,
    googleSiteVerification,
  } = getConfiguredTrackingIds();

  if (googleSiteVerification) {
    injectGoogleSiteVerification(googleSiteVerification);
  }
  if (metaPixelId) {
    injectMetaPixel(metaPixelId);
  }
  if (gaMeasurementId || googleAdsId) {
    injectGoogleTag(gaMeasurementId, googleAdsId);
  }
}

export function syncDynamicCanonicalSeo(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const currentUrl = `${window.location.origin}${window.location.pathname}`;
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical) {
    canonical.setAttribute("href", currentUrl);
  }
  const ogUrl = document.querySelector('meta[property="og:url"]');
  if (ogUrl) {
    ogUrl.setAttribute("content", currentUrl);
  }
}

export function trackLandingViewContent(): void {
  if (typeof window === "undefined") return;
  if (window.fbq) {
    window.fbq("track", "ViewContent", {
      content_name: "Landing Page Asisten Skripsi",
      content_category: "SaaS Akademik",
    });
  }
  if (window.gtag) {
    window.gtag("event", "view_item_list", {
      item_list_name: "Paket Asisten Skripsi",
    });
  }
}

export function trackSelectPlan(tier: "reguler" | "vip", amountIdr: number): void {
  if (typeof window === "undefined") return;
  const planName = tier === "vip" ? "Paket VIP Asisten Skripsi" : "Paket Reguler Asisten Skripsi";
  if (window.fbq) {
    window.fbq("track", "AddToCart", {
      content_name: planName,
      content_ids: [tier],
      content_type: "product",
      value: amountIdr,
      currency: "IDR",
    });
  }
  if (window.gtag) {
    window.gtag("event", "select_item", {
      item_list_name: "Paket Asisten Skripsi",
      items: [
        {
          item_id: tier,
          item_name: planName,
          price: amountIdr,
          currency: "IDR",
          quantity: 1,
        },
      ],
    });
  }
}

export function trackOrderLeadSubmitted(params: {
  orderId: string;
  planTier: "reguler" | "vip";
  planName: string;
  amount: number;
}): void {
  if (typeof window === "undefined") return;
  const { googleAdsId, googleAdsConversionLabel } = getConfiguredTrackingIds();

  if (window.fbq) {
    window.fbq("track", "Lead", {
      content_name: params.planName,
      content_ids: [params.planTier],
      value: params.amount,
      currency: "IDR",
    });
  }
  if (window.gtag) {
    window.gtag("event", "generate_lead", {
      value: params.amount,
      currency: "IDR",
      transaction_id: params.orderId,
      items: [
        {
          item_id: params.planTier,
          item_name: params.planName,
          price: params.amount,
          currency: "IDR",
          quantity: 1,
        },
      ],
    });

    if (googleAdsId && googleAdsConversionLabel) {
      window.gtag("event", "conversion", {
        send_to: `${googleAdsId}/${googleAdsConversionLabel}`,
        value: params.amount,
        currency: "IDR",
        transaction_id: params.orderId,
      });
    }
  }
}

export function trackInitiateCheckout(tier: "reguler" | "vip", amountIdr: number): void {
  if (typeof window === "undefined") return;
  const planName = tier === "vip" ? "Paket VIP Asisten Skripsi" : "Paket Reguler Asisten Skripsi";
  if (window.fbq) {
    window.fbq("track", "InitiateCheckout", {
      content_name: planName,
      content_ids: [tier],
      content_type: "product",
      value: amountIdr,
      currency: "IDR",
      num_items: 1,
    });
  }
  if (window.gtag) {
    window.gtag("event", "begin_checkout", {
      value: amountIdr,
      currency: "IDR",
      items: [
        {
          item_id: tier,
          item_name: planName,
          price: amountIdr,
          currency: "IDR",
          quantity: 1,
        },
      ],
    });
  }
}

export function trackStartFreeTrial(): void {
  if (typeof window === "undefined") return;
  if (window.fbq) {
    window.fbq("track", "StartTrial", {
      value: 0,
      currency: "IDR",
      predicted_ltv: 99000,
    });
  }
  if (window.gtag) {
    window.gtag("event", "sign_up", {
      method: "Google",
    });
  }
}
