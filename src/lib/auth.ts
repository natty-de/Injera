export type UserRole = "buyer" | "seller" | "admin";

export interface AuthAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  provider: "email" | "google";
  passwordHash?: string;
  emailVerified: boolean;
  verificationToken?: string;
  createdAt: string;
}

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  provider: "email" | "google";
  emailVerified: boolean;
}

const ACCOUNTS_KEY = "injera-auth-accounts";
const SESSION_KEY = "injera-auth-session";

export const ROLE_META: Record<
  UserRole,
  { label: string; description: string }
> = {
  buyer: {
    label: "Buyer",
    description: "Browse, save items, and order from local sellers.",
  },
  seller: {
    label: "Seller",
    description: "Post injera, spices, or crafts and manage orders.",
  },
  admin: {
    label: "Admin",
    description: "Review listings, verify sellers, and moderate the market.",
  },
};

function readAccounts(): AuthAccount[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AuthAccount[]) : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: AuthAccount[]) {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore restricted storage errors.
  }
}

function toSession(account: AuthAccount): SessionUser {
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    role: account.role,
    provider: account.provider,
    emailVerified: account.emailVerified,
  };
}

export function getCurrentSession(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

function writeSession(user: SessionUser | null) {
  try {
    if (user) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
    window.dispatchEvent(new Event("injera-auth-change"));
  } catch {
    // Ignore restricted storage errors.
  }
}

export function signOut() {
  writeSession(null);
}

async function hashPassword(password: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const data = new TextEncoder().encode(`injera-v1:${password}`);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return password;
}

function makeToken(): string {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export async function signUpWithEmail(params: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}): Promise<
  | { ok: true; account: AuthAccount; verificationPath: string }
  | { ok: false; error: string }
> {
  const name = params.name.trim();
  const email = params.email.trim().toLowerCase();

  if (name.length < 2) {
    return { ok: false, error: "Please enter your full name." };
  }
  if (!isValidEmail(email)) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  if (params.password.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters." };
  }

  const accounts = readAccounts();
  if (accounts.some((acc) => acc.email === email)) {
    return {
      ok: false,
      error: "An account with this email already exists. Try signing in instead.",
    };
  }

  const token = makeToken();
  const passwordHash = await hashPassword(params.password);
  const account: AuthAccount = {
    id: `usr-${Date.now()}`,
    name,
    email,
    role: params.role,
    provider: "email",
    passwordHash,
    emailVerified: false,
    verificationToken: token,
    createdAt: new Date().toISOString(),
  };

  writeAccounts([account, ...accounts]);

  const verificationPath = `/verify-email?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`;
  return { ok: true, account, verificationPath };
}

export function resendVerificationEmail(
  emailInput: string
): { ok: true; verificationPath: string } | { ok: false; error: string } {
  const email = emailInput.trim().toLowerCase();
  const accounts = readAccounts();
  const index = accounts.findIndex((acc) => acc.email === email);
  if (index === -1) {
    return { ok: false, error: "No account found for that email." };
  }
  if (accounts[index].emailVerified) {
    return { ok: false, error: "This email is already verified. You can sign in." };
  }

  const token = makeToken();
  accounts[index] = { ...accounts[index], verificationToken: token };
  writeAccounts(accounts);

  return {
    ok: true,
    verificationPath: `/verify-email?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`,
  };
}

export function verifyEmailToken(
  emailInput: string,
  tokenInput: string
): { ok: true; user: SessionUser } | { ok: false; error: string } {
  const email = emailInput.trim().toLowerCase();
  const token = tokenInput.trim();
  if (!email || !token) {
    return { ok: false, error: "Missing verification token or email." };
  }

  const accounts = readAccounts();
  const index = accounts.findIndex((acc) => acc.email === email);
  if (index === -1) {
    return { ok: false, error: "Account not found. Please create an account first." };
  }

  const account = accounts[index];
  if (account.emailVerified) {
    const user = toSession(account);
    writeSession(user);
    return { ok: true, user };
  }

  if (account.verificationToken !== token) {
    return {
      ok: false,
      error: "This verification link is invalid or expired. Request a new one from Sign in.",
    };
  }

  const updated: AuthAccount = {
    ...account,
    emailVerified: true,
    verificationToken: undefined,
  };
  accounts[index] = updated;
  writeAccounts(accounts);

  const user = toSession(updated);
  writeSession(user);
  return { ok: true, user };
}

export async function signInWithEmail(
  emailInput: string,
  password: string
): Promise<
  | { ok: true; user: SessionUser }
  | { ok: false; error: string; needsVerification?: boolean; verificationPath?: string }
> {
  const email = emailInput.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  if (!password) {
    return { ok: false, error: "Please enter your password." };
  }

  const accounts = readAccounts();
  const account = accounts.find((acc) => acc.email === email);
  if (!account) {
    return { ok: false, error: "No account found with this email." };
  }
  if (account.provider === "google") {
    return {
      ok: false,
      error: "This account uses Google sign-in. Click \"Continue with Google\" above.",
    };
  }

  const hash = await hashPassword(password);
  if (account.passwordHash !== hash) {
    return { ok: false, error: "Incorrect password. Please try again." };
  }

  if (!account.emailVerified) {
    const token = account.verificationToken || makeToken();
    return {
      ok: false,
      needsVerification: true,
      verificationPath: `/verify-email?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`,
      error: "Please verify your email address before signing in.",
    };
  }

  const user = toSession(account);
  writeSession(user);
  return { ok: true, user };
}

export function signInWithGoogle(params: {
  name: string;
  email: string;
  role: UserRole;
}): { ok: true; user: SessionUser } | { ok: false; error: string } {
  const email = params.email.trim().toLowerCase();
  const name = params.name.trim() || email.split("@")[0];
  if (!isValidEmail(email)) {
    return { ok: false, error: "Please enter a valid Google email address." };
  }

  const accounts = readAccounts();
  const index = accounts.findIndex((acc) => acc.email === email);

  let account: AuthAccount;
  if (index !== -1) {
    account = {
      ...accounts[index],
      name,
      role: params.role,
      provider: "google",
      emailVerified: true,
      verificationToken: undefined,
    };
    accounts[index] = account;
  } else {
    account = {
      id: `google-${Date.now()}`,
      name,
      email,
      role: params.role,
      provider: "google",
      emailVerified: true,
      createdAt: new Date().toISOString(),
    };
    accounts.unshift(account);
  }

  writeAccounts(accounts);
  const user = toSession(account);
  writeSession(user);
  return { ok: true, user };
}
