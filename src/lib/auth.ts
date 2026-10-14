import { cookies } from "next/headers";
import crypto from "node:crypto";
import { prisma } from "./db";
import { TEACHER_BILLING_KEYS } from "./tuition-calculation";
import { FEATURES } from "@/config/features";

const SESSION_COOKIE = "bh_session";

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set");
  return s;
}

function sign(value: string, passwordHash: string): string {
  return crypto.createHmac("sha256", secret()).update(`${value}.${passwordHash}`).digest("hex");
}

function makeToken(userId: string, passwordHash: string): string {
  const expires = Date.now() + 1000 * 60 * 60 * 24 * 14; // 14 days
  const payload = `${userId}.${expires}`;
  return `${payload}.${sign(payload, passwordHash)}`;
}

function parseToken(token: string): { userId: string; expires: string; signature: string } | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, expiresStr, sig] = parts;
  const expires = Number(expiresStr);
  if (!userId || !sig || !Number.isSafeInteger(expires) || expires < Date.now()) return null;
  return { userId, expires: expiresStr, signature: sig };
}

function equalHex(first: string, second: string): boolean {
  if (!/^(?:[0-9a-f]{2})+$/i.test(first) || !/^(?:[0-9a-f]{2})+$/i.test(second)) return false;
  const a = Buffer.from(first, "hex");
  const b = Buffer.from(second, "hex");
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expected] = stored.split(":");
  if (!salt || !expected) return false;
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return equalHex(hash, expected);
}

export async function createSession(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true } });
  if (!user) throw new Error("User not found");
  const token = makeToken(userId, user.password);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getCurrentUser() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = parseToken(token);
  if (!payload) return null;
  const user = await prisma.user.findUnique({ where: { id: payload.userId } });
  if (!user || !user.active) return null;
  const expected = sign(`${payload.userId}.${payload.expires}`, user.password);
  if (!equalHex(payload.signature, expected)) return null;
  return user;
}

export async function requireUser(): Promise<NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>> {
  const user = await getCurrentUser();
  if (!user) {
    const { redirect } = await import("next/navigation");
    redirect("/login");
  }
  return user!;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "OWNER") {
    const { redirect } = await import("next/navigation");
    redirect("/");
  }
  return user;
}

export async function getPermissionsForRole(role: string): Promise<string[]> {
  if (role === "OWNER") {
    const perms = await prisma.permission.findMany({ select: { key: true } });
    return perms.map((p) => p.key);
  }
  const rps = await prisma.rolePermission.findMany({
    where: { role },
    include: { permission: true },
  });
  return rps.map((rp) => rp.permission.key);
}

export async function getPermissionsForUser(user: { id: string; role: string }): Promise<string[]> {
  if (user.role !== "TEACHER") return getPermissionsForRole(user.role);
  if (!FEATURES.tuitionBilling) return [];
  const grants = await prisma.userPermission.findMany({ where: { userId: user.id }, include: { permission: true } });
  return grants.map(g => g.permission.key).filter(key => (TEACHER_BILLING_KEYS as readonly string[]).includes(key));
}

export async function hasPermission(user: { id: string; role: string }, key: string): Promise<boolean> {
  if (user.role === "OWNER") return true;
  const perms = await getPermissionsForUser(user);
  return perms.includes(key);
}

export async function requirePermission(key: string) {
  const user = await requireUser();
  if (user.role === "OWNER") return user;
  const perms = await getPermissionsForUser(user);
  if (!perms.includes(key)) {
    const { redirect } = await import("next/navigation");
    redirect("/");
  }
  return user;
}
