import dotenv from "dotenv";
import {
  generateNewLicenseKey,
  listAllLicenses,
  toggleRevokeLicense,
  resetLicenseDevices,
  LicenseTier,
} from "../server/licenseService.ts";
import { ALL_VALID_TIERS, normalizeLicenseTier } from "../shared/licensePlans.ts";

dotenv.config();

/**
 * CLI Keygen & License Manager (100% Terminal / Server-Side Only — Zero Web Exposure)
 *
 * Contoh penggunaan:
 *   npm run keygen -- generate --name "Budi Santoso" --email "budi@kampus.ac.id" --tier reguler
 *   npm run keygen -- generate --name "Siti Rahma" --email "siti@kampus.ac.id" --tier vip
 *   npm run keygen -- list
 *   npm run keygen -- revoke --key AD-REG7-XXXX-XXXX-XXXXXX --reason "Refund / Pembajakan"
 *   npm run keygen -- unrevoke --key AD-REG7-XXXX-XXXX-XXXXXX
 *   npm run keygen -- reset-devices --key AD-REG7-XXXX-XXXX-XXXXXX
 */

function parseArgs(argv: string[]): { command: string; flags: Record<string, string> } {
  const [command = "help", ...rest] = argv;
  const flags: Record<string, string> = {};
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = rest[i + 1];
      if (next && !next.startsWith("--")) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = "true";
      }
    }
  }
  return { command, flags };
}

function printHelp() {
  console.log(`
Asisten Skripsi — CLI Keygen Privat (Tanpa Web UI)
================================================
Perintah tersedia:
  generate       Terbitkan kode lisensi baru
    --name       Nama lengkap pembeli (wajib)
    --email      Email pembeli (wajib)
    --phone      Nomor WhatsApp (opsional)
    --tier       trial | reguler | vip | personal | duo | campus (default: reguler)
    --days       Jumlah hari atau "lifetime" (default sesuai paket: trial 14h, reguler 180h, vip 365h)

  list           Tampilkan semua lisensi terdaftar & kuota judul/perangkat
  revoke         Blokir kode lisensi secara jarak jauh
    --key        Kode lisensi (wajib)
    --reason     Alasan pemblokiran (opsional)
  unrevoke       Buka blokir kode lisensi (--key wajib)
  reset-devices  Kosongkan slot perangkat agar pembeli bisa berpindah browser/laptop (--key wajib)
`);
}

const { command, flags } = parseArgs(process.argv.slice(2));

switch (command) {
  case "generate": {
    const ownerName = flags.name;
    const ownerEmail = flags.email;
    if (!ownerName || !ownerEmail) {
      console.error("Error: --name dan --email wajib diisi.");
      process.exit(1);
    }
    const tierInput = (flags.tier || "reguler").toLowerCase();
    const validTier: LicenseTier = (ALL_VALID_TIERS as string[]).includes(tierInput)
      ? normalizeLicenseTier(tierInput)
      : "reguler";
    const daysRaw = flags.days?.toLowerCase();
    const durationDays =
      daysRaw === undefined
        ? undefined
        : daysRaw === "lifetime" || daysRaw === "null"
        ? null
        : Number(daysRaw) || undefined;

    const record = generateNewLicenseKey({
      ownerName,
      ownerEmail,
      ownerPhone: flags.phone,
      tier: validTier,
      durationDays,
      provider: "manual",
      notes: "Diterbitkan via CLI privat (terminal server)",
    });

    console.log("\nLisensi resmi berhasil diterbitkan (CLI Privat):");
    console.log("  Kode Lisensi :", record.licenseKey);
    console.log("  Pemilik      :", `${record.ownerName} <${record.ownerEmail}>`);
    console.log(
      "  Paket / Kuota:",
      `${record.tier.toUpperCase()} (${record.maxProjects ?? 7} judul · ${record.maxDevices} perangkat · Ekspor: ${
        record.allowExport ? "YA" : "TIDAK"
      })`
    );
    console.log("  Masa Berlaku :", record.expiresAt || "Seumur Hidup (Lifetime)");
    console.log("");
    break;
  }

  case "list": {
    const records = listAllLicenses();
    console.log(`\nTotal Lisensi Terdaftar: ${records.length}`);
    for (const r of records) {
      console.log(
        `- ${r.licenseKey} | ${r.revoked ? "DIBLOKIR" : "AKTIF"} | ${r.tier} (${r.boundDevices.length}/${r.maxDevices}) | ${r.ownerName} <${r.ownerEmail}> | via ${r.provider || "manual"}`
      );
    }
    console.log("");
    break;
  }

  case "revoke": {
    if (!flags.key) {
      console.error("Error: --key wajib diisi.");
      process.exit(1);
    }
    const updated = toggleRevokeLicense(flags.key, true, flags.reason);
    if (!updated) {
      console.error("Error: Kode lisensi tidak ditemukan.");
      process.exit(1);
    }
    console.log(`Lisensi ${updated.licenseKey} berhasil DIBLOKIR.`);
    break;
  }

  case "unrevoke": {
    if (!flags.key) {
      console.error("Error: --key wajib diisi.");
      process.exit(1);
    }
    const updated = toggleRevokeLicense(flags.key, false);
    if (!updated) {
      console.error("Error: Kode lisensi tidak ditemukan.");
      process.exit(1);
    }
    console.log(`Blokir lisensi ${updated.licenseKey} berhasil dibuka.`);
    break;
  }

  case "reset-devices": {
    if (!flags.key) {
      console.error("Error: --key wajib diisi.");
      process.exit(1);
    }
    const updated = resetLicenseDevices(flags.key);
    if (!updated) {
      console.error("Error: Kode lisensi tidak ditemukan.");
      process.exit(1);
    }
    console.log(`Slot perangkat untuk ${updated.licenseKey} berhasil direset (0/${updated.maxDevices}).`);
    break;
  }

  default:
    printHelp();
    break;
}
