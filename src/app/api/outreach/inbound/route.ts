import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { featureDisabledResponse } from "@/config/feature-guards";

function secretMatches(provided: string, expected: string): boolean {
  const first = Buffer.from(provided);
  const second = Buffer.from(expected);
  if (first.length !== second.length) return false;
  return timingSafeEqual(first, second);
}

interface LeadPayload {
  name?: unknown;
  business?: unknown;
  phone?: unknown;
  email?: unknown;
  challenge?: unknown;
  submittedAt?: unknown;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: NextRequest) {
  const disabled = featureDisabledResponse("outreach");
  if (disabled) return disabled;

  const expected = process.env.OUTREACH_INBOUND_SECRET;
  if (!expected) {
    return NextResponse.json({ ok: false, error: "Webhook not configured." }, { status: 500 });
  }

  const provided = request.headers.get("x-webhook-secret") ?? "";
  if (!provided || !secretMatches(provided, expected)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  let body: LeadPayload;
  try {
    const payload: unknown = await request.json();
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return NextResponse.json({ ok: false, error: "Expected a JSON object." }, { status: 400 });
    }
    body = payload as LeadPayload;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const business = stringValue(body.business);
  if (!business) {
    return NextResponse.json({ ok: false, error: "Missing business name." }, { status: 400 });
  }

  const submittedAt = stringValue(body.submittedAt);
  const date = submittedAt && !Number.isNaN(Date.parse(submittedAt)) ? new Date(submittedAt) : new Date();

  try {
    const record = await prisma.outreach.create({
      data: {
        businessName: business,
        contactName: stringValue(body.name) || null,
        phone: stringValue(body.phone) || null,
        email: stringValue(body.email) || null,
        sector: "Website Lead",
        source: "Website",
        status: "NEW",
        remarks: stringValue(body.challenge) || null,
        date,
      },
    });
    return NextResponse.json({ ok: true, id: record.id });
  } catch (error) {
    console.error("Inbound outreach lead creation failed:", error);
    return NextResponse.json({ ok: false, error: "Could not save lead." }, { status: 500 });
  }
}
