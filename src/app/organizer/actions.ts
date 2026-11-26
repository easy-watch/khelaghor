"use server";

import { signOut } from "@/auth";

/**
 * Shared server action for signing out an authenticated organizer.
 */
export async function organizerSignOutAction() {
  await signOut();
}
