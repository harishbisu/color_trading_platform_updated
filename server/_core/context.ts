import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import * as db from "../db";
import { COOKIE_NAME } from "@shared/const";
import { verifySessionToken } from "server/authLogic";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: Partial<User> | null;
  session: {
    isAuthenticated: boolean;
    openId: string | null;
    name: string | null;
  };
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;
  let sessionData: { openId: string; name: string } | null = null;

  try {
    // Get session cookie
    const sessionCookie = opts.req.cookies?.[COOKIE_NAME];

    if (sessionCookie) {
      // Verify session token
      sessionData = await verifySessionToken(sessionCookie);

      if (sessionData) {
        // Get user from database
        user = (await db.getUserByOpenId(sessionData.openId)) ?? null;

        if (user) {
          // Update last signed in
          await db.updateUserLastSignedIn(user.openId);
        }
      }
    }
  } catch (error) {
    // Authentication is optional for public procedures
    console.debug("[Auth] Context creation error:", (error as Error).message);
    user = null;
    sessionData = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    session: {
      isAuthenticated: !!user,
      openId: sessionData?.openId || null,
      name: sessionData?.name || user?.name || null,
    },
  };
}
