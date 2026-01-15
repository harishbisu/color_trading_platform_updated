import type { Request } from "express";
import * as db from "./db";
import { COOKIE_NAME } from "@shared/const";
import { verifySessionToken } from "./authLogic";
import { ForbiddenError } from "@shared/_core/errors";

export async function authenticateRequest(req: Request) {
  // Get session cookie
  const sessionCookie = req.cookies?.[COOKIE_NAME];
  
  if (!sessionCookie) {
    throw ForbiddenError("No session found");
  }

  // Verify session
  const session = await verifySessionToken(sessionCookie);
  
  if (!session) {
    throw ForbiddenError("Invalid or expired session");
  }

  // Get user from database
  const user = await db.getUserByOpenId(session.openId);
  
  if (!user) {
    throw ForbiddenError("User not found");
  }

  // Update last signed in
  await db.updateUserLastSignedIn(user.openId);

  return user;
}

export async function getAuthenticatedUser(req: Request){
  try {
    return await authenticateRequest(req);
  } catch (error) {
    return null;
  }
}

export function getSessionFromRequest(req: Request) {
  return req.cookies?.[COOKIE_NAME];
}

export function clearSession(res: any) {
  res.clearCookie(COOKIE_NAME);
}