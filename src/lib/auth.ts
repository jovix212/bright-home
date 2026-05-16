import { cookies } from "next/headers";
import crypto from "node:crypto";
import { prisma } from "./db";

const SESSION_COOKIE = "bh_session";

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set");
  return s;
}

function sign(value: string): string {
  return crypto.createHmac("sha256", secret()).update(value).digest("hex");
}

function makeToken(userId: string): string {
  const expires = Date.now() + 1000 * 60 * 60 * 24 * 14; // 14 days
  const payload = `${userId}.${expires}`;
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token: string): { userId: string } | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, expiresStr, sig] = parts;
  const payload = `${userId}.${expiresStr}`;
  if (sign(payload) !== sig) return null;
  if (Number(expiresStr) < Date.now()) return null;
  return { userId };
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
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(expected));
}

export async function createSession(userId: string) {
  const token = makeToken(userId);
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
  const payload = verifyToken(token);
  if (!payload) return null;
  const user = await prisma.user.findUnique({ where: { id: payload.userId } });
  if (!user || !user.active) return null;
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

export async function hasPermission(user: { role: string }, key: string): Promise<boolean> {
  if (user.role === "OWNER") return true;
  const perms = await getPermissionsForRole(user.role);
  return perms.includes(key);
}

export async function requirePermission(key: string) {
  const user = await requireUser();
  if (user.role === "OWNER") return user;
  const perms = await getPermissionsForRole(user.role);
  if (!perms.includes(key)) {
    const { redirect } = await import("next/navigation");
    redirect("/");
  }
  return user;
}
