"use client";
/** عميل Better Auth للواجهة: الجلسة كوكي httpOnly يضعها الخادم، لا رموز في التخزين المحلي */
import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields, usernameClient } from "better-auth/client/plugins";
import type { auth } from "@/server/better-auth";

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<typeof auth>(), usernameClient()],
});

export const { signIn, signUp, signOut, useSession } = authClient;
