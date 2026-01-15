import bcrypt from "bcryptjs";
import { InsertUser, users } from "../drizzle/schema";
import * as db from "./db";
import { eq } from "drizzle-orm";
import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import type { Response, Request } from "express";

const SALT_ROUNDS = 10;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function comparePassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function registerUser(
  name: string,
  email: string,
  password: string,
  res: Response,
  req: Request
) {
  const database = await db.getDb();
  if (!database) {
    return { success: false, error: "Database not available" };
  }

  // Check if user already exists
  const existingUser = await database
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existingUser.length > 0) {
    return { success: false, error: "User with this email already exists" };
  }

  const hashedPassword = await hashPassword(password);
  const openId = `email|${email}`;

  const newUser: InsertUser = {
    openId,
    name,
    email,
    password: hashedPassword,
    loginMethod: "email",
    lastSignedIn: new Date(),
  };

  try {
    await db.upsertUser(newUser);
    const user = await db.getUserByOpenId(openId);

    if (!user) {
      return { success: false, error: "Failed to create user" };
    }

    // Create session (using simplified session creation)
    const sessionToken = await createSessionToken(openId, {
      name: name,
      expiresInMs: ONE_YEAR_MS,
    });

    const cookieOptions = getSessionCookieOptions(req);
    res.cookie(COOKIE_NAME, sessionToken, {
      ...cookieOptions,
      maxAge: ONE_YEAR_MS,
    });

    return { success: true, user };
  } catch (error) {
    console.error("[Auth] Registration failed", error);
    return { success: false, error: "Registration failed" };
  }
}

export async function loginUser(
  email: string,
  password: string,
  res: Response,
  req: Request
) {
  const database = await db.getDb();
  if (!database) {
    return { success: false, error: "Database not available" };
  }

  const result = await database
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (result.length === 0) {
    return { success: false, error: "Invalid email or password" };
  }

  const user = result[0];
  if (!user.password) {
    return {
      success: false,
      error: "This account uses a different login method",
    };
  }

  const isPasswordValid = await comparePassword(password, user.password);
  if (!isPasswordValid) {
    return { success: false, error: "Invalid email or password" };
  }

  // Create session
  const sessionToken = await createSessionToken(user.openId, {
    name: user.name || "",
    expiresInMs: ONE_YEAR_MS,
  });

  const cookieOptions = getSessionCookieOptions(req);
  res.cookie(COOKIE_NAME, sessionToken, {
    ...cookieOptions,
    maxAge: ONE_YEAR_MS,
  });

  // Update last signed in
  await db.upsertUser({
    openId: user.openId,
    lastSignedIn: new Date(),
  });

  return { success: true, user };
}

// Simple session token creation (replaces SDK dependency)
export async function createSessionToken(
  openId: string,
  options: { expiresInMs?: number; name?: string } = {}
): Promise<string> {
  const issuedAt = Date.now();
  const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
  const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1000);

  // In a real app, use a proper JWT library
  // This is a simplified version using a signature for basic security
  const payload = {
    openId,
    name: options.name || "",
    exp: expirationSeconds,
    iat: Math.floor(issuedAt / 1000),
  };

  const secret = process.env.SESSION_SECRET || "default_secret_key_change_me";
  const data = Buffer.from(JSON.stringify(payload)).toString("base64");

  // Simple signature using a hash of data + secret
  const crypto = await import("crypto");
  const signature = crypto
    .createHmac("sha256", secret)
    .update(data)
    .digest("hex");

  return `${data}.${signature}`;
}

// Simple session verification
export async function verifySessionToken(
  token: string
): Promise<{ openId: string; name: string } | null> {
  try {
    const [data, signature] = token.split(".");
    if (!data || !signature) return null;

    const secret = process.env.SESSION_SECRET || "default_secret_key_change_me";
    const crypto = await import("crypto");
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(data)
      .digest("hex");

    if (signature !== expectedSignature) {
      console.warn("[Auth] Invalid session signature");
      return null;
    }

    const decoded = JSON.parse(Buffer.from(data, "base64").toString());

    // Check expiration
    if (decoded.exp && Date.now() / 1000 > decoded.exp) {
      return null;
    }

    if (!decoded.openId) {
      return null;
    }

    return {
      openId: decoded.openId,
      name: decoded.name || "",
    };
  } catch (error) {
    console.warn("[Auth] Session verification failed", error);
    return null;
  }
}
