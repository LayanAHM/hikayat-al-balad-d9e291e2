import { supabase } from "@/integrations/supabase/client";
import type { LanguageCode, UserProfile } from "./types";

export const AUTH_EMAIL_DOMAIN = "hikayat.app";

/** Normalizes a username the way it is stored and compared. */
export function normalizeUsername(raw: string): string {
  return raw.trim().normalize("NFKC");
}

/**
 * Maps a username to the internal sign-in address. Latin usernames map directly
 * (layan_m -> layan_m@hikayat.app); others (e.g. Arabic) map to a stable hash.
 */
export async function usernameToEmail(username: string): Promise<string> {
  const lower = normalizeUsername(username).toLowerCase();
  if (/^[a-z0-9._-]+$/.test(lower) && lower.length <= 60) {
    return `${lower}@${AUTH_EMAIL_DOMAIN}`;
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(lower));
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 40);
  return `u_${hex}@${AUTH_EMAIL_DOMAIN}`;
}

export type AuthErrorKind = "taken" | "wrong" | "connection";

export const AUTH_ERROR_COPY: Record<LanguageCode, Record<AuthErrorKind, string>> = {
  ar: {
    taken: "اسم المستخدم هذا مستخدم من قبل، جرّب اسم ثاني.",
    wrong: "اسم المستخدم أو كلمة المرور غير صحيحة.",
    connection: "صار خطأ في الاتصال، حاول مرة ثانية.",
  },
  en: {
    taken: "This username is already taken. Please choose another one.",
    wrong: "Incorrect username or password.",
    connection: "Connection error. Please try again.",
  },
  ur: {
    taken: "یہ صارف نام پہلے سے لیا جا چکا ہے، کوئی اور نام آزمائیں۔",
    wrong: "صارف کا نام یا پاس ورڈ غلط ہے۔",
    connection: "رابطے میں خرابی، دوبارہ کوشش کریں۔",
  },
  id: {
    taken: "Nama pengguna ini sudah dipakai. Silakan pilih yang lain.",
    wrong: "Nama pengguna atau kata sandi salah.",
    connection: "Kesalahan koneksi. Silakan coba lagi.",
  },
  tr: {
    taken: "Bu kullanıcı adı zaten alınmış. Lütfen başka bir ad seçin.",
    wrong: "Kullanıcı adı veya şifre hatalı.",
    connection: "Bağlantı hatası. Lütfen tekrar deneyin.",
  },
  fr: {
    taken: "Ce nom d’utilisateur est déjà pris. Choisissez-en un autre.",
    wrong: "Nom d’utilisateur ou mot de passe incorrect.",
    connection: "Erreur de connexion. Veuillez réessayer.",
  },
};

export class AuthError extends Error {
  constructor(public kind: AuthErrorKind) {
    super(kind);
  }
}

function classify(err: { code?: string; message?: string; status?: number }): AuthErrorKind {
  const code = err.code ?? "";
  const msg = (err.message ?? "").toLowerCase();
  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    code === "23505" ||
    msg.includes("already registered") ||
    msg.includes("already been registered") ||
    msg.includes("duplicate")
  )
    return "taken";
  if (code === "invalid_credentials" || msg.includes("invalid login credentials")) return "wrong";
  return "connection";
}

/** Loads the signed-in user (guest or account) with their visited landmarks. */
export async function loadCurrentUser(): Promise<{
  user: UserProfile;
  preferredLanguage: LanguageCode | null;
} | null> {
  const { data } = await supabase.auth.getUser();
  const authUser = data.user;
  if (!authUser) return null;
  const [profileRes, progressRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("username, preferred_language")
      .eq("id", authUser.id)
      .maybeSingle(),
    supabase.from("progress").select("landmark_id").eq("user_id", authUser.id).limit(500),
  ]);
  const isGuest = Boolean(authUser.is_anonymous);
  return {
    user: {
      id: authUser.id,
      name: profileRes.data?.username ?? (isGuest ? "Guest" : ""),
      email: "",
      isGuest,
      visitedIds: (progressRes.data ?? []).map((r) => r.landmark_id),
    },
    preferredLanguage: (profileRes.data?.preferred_language as LanguageCode | undefined) ?? null,
  };
}

export async function signInWithUsername(username: string, password: string) {
  const email = await usernameToEmail(username);
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new AuthError(classify(error));
}

export async function signUpWithUsername(
  username: string,
  password: string,
  preferredLanguage: LanguageCode,
) {
  const clean = normalizeUsername(username);
  const { data: current } = await supabase.auth.getUser();
  if (current.user?.is_anonymous) {
    // A guest creating an account keeps the same user id (and its progress).
    await upgradeGuest(clean, password);
    return;
  }
  const email = await usernameToEmail(clean);
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { username: clean } },
  });
  if (error) throw new AuthError(classify(error));
  // With email confirmation off, an existing address returns a user without identities.
  if (data.user && (data.user.identities?.length ?? 0) === 0) throw new AuthError("taken");
  if (data.user) {
    await supabase
      .from("profiles")
      .update({ preferred_language: preferredLanguage })
      .eq("id", data.user.id);
  }
}

export async function continueAsGuest(preferredLanguage: LanguageCode) {
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) throw new AuthError("connection");
  if (data.user) {
    await supabase
      .from("profiles")
      .update({ preferred_language: preferredLanguage })
      .eq("id", data.user.id);
  }
}

/** Converts the current anonymous user into a permanent account (same user id). */
export async function upgradeGuest(username: string, password: string) {
  const clean = normalizeUsername(username);
  const email = await usernameToEmail(clean);
  const { data, error } = await supabase.auth.updateUser({
    email,
    password,
    data: { username: clean },
  });
  if (error) throw new AuthError(classify(error));
  if (data.user) {
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ username: clean })
      .eq("id", data.user.id);
    if (profileError) throw new AuthError(classify(profileError));
  }
}

export async function signOut() {
  await supabase.auth.signOut();
}

export async function setLandmarkVisited(userId: string, landmarkId: string, visited: boolean) {
  if (visited) {
    await supabase
      .from("progress")
      .upsert({ user_id: userId, landmark_id: landmarkId }, { onConflict: "user_id,landmark_id", ignoreDuplicates: true });
  } else {
    await supabase.from("progress").delete().eq("user_id", userId).eq("landmark_id", landmarkId);
  }
}

export async function savePreferredLanguage(userId: string, lang: LanguageCode) {
  await supabase.from("profiles").update({ preferred_language: lang }).eq("id", userId);
}

export interface RouteState {
  start_mode: "beginning" | "nearest";
  minutes: number;
  current_index: number;
}

export async function loadRouteState(userId: string): Promise<RouteState | null> {
  const { data } = await supabase
    .from("route_state")
    .select("start_mode, minutes, current_index")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return null;
  return {
    start_mode: data.start_mode === "nearest" ? "nearest" : "beginning",
    minutes: data.minutes,
    current_index: data.current_index,
  };
}

export async function saveRouteState(userId: string, state: RouteState) {
  await supabase
    .from("route_state")
    .upsert({ user_id: userId, ...state, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
}

export async function submitRating(userId: string, stars: number, comment: string | null) {
  const clean = stars <= 3 && comment && comment.trim() ? comment.trim().slice(0, 1000) : null;
  const { error } = await supabase
    .from("ratings")
    .insert({ user_id: userId, stars, comment: clean });
  if (error) throw new Error(error.message);
}