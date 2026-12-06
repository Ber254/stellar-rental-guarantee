import { compare, hash } from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";

import { db } from "@/lib/db";
import { users, type User } from "@/lib/db/schema";
import { serverEnv } from "@/lib/env";

const SESSION_COOKIE = "rg_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

const secretKey = () => new TextEncoder().encode(serverEnv.authSecret());

export const hashPassword = (password: string) => hash(password, 10);

export const verifyPassword = (password: string, passwordHash: string) =>
  compare(password, passwordHash);

/** Signs a session token bound to the user's current session version. */
export async function issueSessionToken(userId: string): Promise<string> {
  const [user] = await db
    .select({ sessionVersion: users.sessionVersion })
    .from(users)
    .where(eq(users.id, userId));
  return new SignJWT({ sub: userId, sv: user?.sessionVersion ?? 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

/** The user a token belongs to, or null if it is invalid, expired or revoked. */
export async function userFromSessionToken(token: string): Promise<User | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    const userId = payload.sub;
    if (!userId) return null;
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    if (!user) return null;
    // Tokens issued before session versions existed carry no `sv`: version 0.
    const tokenVersion = typeof payload.sv === "number" ? payload.sv : 0;
    return tokenVersion === user.sessionVersion ? user : null;
  } catch {
    return null;
  }
}

/** Revokes every session token issued to the user so far. */
export async function revokeSessions(userId: string) {
  await db
    .update(users)
    .set({ sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, userId));
}

export async function createSession(userId: string) {
  const token = await issueSessionToken(userId);
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

/** Logs out and revokes every session token issued to this user so far. */
export async function destroySession() {
  const user = await getCurrentUser();
  if (user) await revokeSessions(user.id);
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<User | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  return token ? userFromSessionToken(token) : null;
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export class UnauthorizedError extends Error {
  constructor() {
    super("Unauthorized");
    this.name = "UnauthorizedError";
  }
}
