"use server";

import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import type { FormState } from "./auth";

/**
 * Removes a user and everything they entered. Admins can't remove themselves or another admin: take the admin flag
 * off with SQL first. There is deliberately no action to make or unmake an admin.
 */
export async function removeUser(userId: number, _: FormState): Promise<FormState> {
  const admin = await requireAdmin();
  if (!Number.isSafeInteger(userId)) return { error: "That user doesn't exist." };
  if (userId === admin.id) return { error: "You can't remove yourself." };

  // One statement, so a user made admin a moment ago can't be removed. Sessions and everything they entered cascade.
  const { rowCount } = await pool.query("DELETE FROM users WHERE id = $1 AND NOT is_admin", [userId]);
  if (!rowCount) {
    const { rows } = await pool.query("SELECT 1 FROM users WHERE id = $1", [userId]);
    return { error: rows[0] ? "Another admin can't be removed here." : "That user was already removed." };
  }
  revalidatePath("/admin/users");
  return undefined;
}
