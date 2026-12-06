import { NextResponse } from "next/server";

const fingerprintPattern = /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/;

export async function GET() {
  const fingerprints = [...new Set(
    (process.env.ANDROID_APP_LINK_SHA256_CERTS ?? "")
      .split(",")
      .map((fingerprint) => fingerprint.trim().toUpperCase())
      .filter((fingerprint) => fingerprintPattern.test(fingerprint)),
  )];

  const statements = fingerprints.length
    ? [{
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.khelaghor.app",
          sha256_cert_fingerprints: fingerprints,
        },
      }]
    : [];

  return NextResponse.json(statements, {
    headers: {
      "Cache-Control": fingerprints.length ? "public, max-age=3600" : "no-store",
      "Content-Type": "application/json",
    },
  });
}
