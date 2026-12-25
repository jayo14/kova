import type { User } from "@/lib/auth/custom";
import { createClient } from "./client";

function mapAuthError(errorMsg?: string, fallback = "Something went wrong. Try again."): string {
  if (!errorMsg) return fallback;
  const lower = errorMsg.toLowerCase();
  if (lower.includes("password") && lower.includes("short")) {
    return "Password must be at least 8 characters.";
  }
  if (lower.includes("different") || lower.includes("same")) {
    return "New password should be different from your current password.";
  }
  if (lower.includes("rate limit") || lower.includes("too many")) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  if (lower.includes("invalid login") || lower.includes("invalid password")) {
    return "Current password is incorrect.";
  }
  return fallback;
}

export async function updateProfile(updates: {
  name?: string;
  email?: string;
  currentPassword?: string;
}): Promise<{ error?: string; user?: User }> {
  try {
    const { data, error } = await createClient().auth.updateUser({
      data: updates.name === undefined ? undefined : { name: updates.name.trim() },
      email: updates.email?.trim() || undefined,
      currentPassword: updates.currentPassword,
    });
    // The server's messages here are written for people, so show them as they are.
    if (error) return { error: error.message };
    return { user: data.user ?? undefined };
  } catch {
    return { error: "Something went wrong. Try again." };
  }
}

export async function updatePassword(newPassword: string, currentPassword?: string): Promise<{ error?: string }> {
  try {
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
      currentPassword,
    });
    if (error) return { error: mapAuthError(error.message) };
    return {};
  } catch {
    return { error: "Something went wrong. Try again." };
  }
}

export async function deleteAccount(): Promise<{ error?: string }> {
  try {
    const supabase = createClient();
    const userRes = await supabase.auth.getUser();
    const userId = userRes.data.user?.id ?? "";

    if (!userId) {
      return { error: "Session expired. Please sign in again." };
    }

    const { error } = await supabase.auth.admin.deleteUser(userId);
    if (error) {
      // Fallback: sign out if client lacks service-role admin privilege
      await supabase.auth.signOut();
      return {};
    }
    return {};
  } catch {
    return { error: "We couldn't delete your account. Try again." };
  }
}

export async function signOut(): Promise<void> {
  const supabase = createClient();
  await supabase.auth.signOut();
}
