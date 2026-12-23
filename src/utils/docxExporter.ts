import { ThesisProject } from "../types/thesis.ts";
import { apiFetch } from "./apiKeyStorage.ts";

export class LicenseRequiredError extends Error {
  code: "LICENSE_REQUIRED" | "UPGRADE_REQUIRED";
  constructor(message: string, code: "LICENSE_REQUIRED" | "UPGRADE_REQUIRED" = "LICENSE_REQUIRED") {
    super(message);
    this.name = "LicenseRequiredError";
    this.code = code;
  }
}

/**
 * Request a licensed Microsoft Word (.docx) export from the backend server.
 * Enforces server-side HMAC + HWID + plan export permission before building the document.
 */
export async function exportThesisToDocx(project: ThesisProject): Promise<Blob> {
  const response = await apiFetch("/api/export-docx", {
    method: "POST",
    body: JSON.stringify({ project }),
  });

  if (!response.ok) {
    let errData: any = null;
    try {
      errData = await response.json();
    } catch {
      // Ignore non-JSON error body
    }

    if (response.status === 401) {
      throw new LicenseRequiredError(
        errData?.error ||
          "Sesi login Gmail Anda telah berakhir atau digantikan oleh perangkat lain. Silakan login ulang.",
        "LICENSE_REQUIRED"
      );
    }

    if (response.status === 403 && errData?.code === "UPGRADE_REQUIRED") {
      throw new LicenseRequiredError(
        errData.error ||
          "Fitur Ekspor Microsoft Word (.docx) tidak tersedia pada paket Uji Coba Gratis. Upgrade ke paket Reguler atau VIP.",
        "UPGRADE_REQUIRED"
      );
    }

    if (response.status === 403 && errData?.code === "LICENSE_REQUIRED") {
      throw new LicenseRequiredError(
        errData.error ||
          "Fitur Ekspor Microsoft Word (.docx) memerlukan paket Reguler atau VIP yang aktif.",
        "LICENSE_REQUIRED"
      );
    }

    throw new Error(
      errData?.error || "Gagal mengekspor berkas Microsoft Word (.docx) dari server."
    );
  }

  return await response.blob();
}

/**
 * Triggers browser download for generated Docx blob
 */
export function downloadDocxBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".docx") ? filename : `${filename}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
