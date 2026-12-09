import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db/prisma";
import { encryptSecret } from "@/lib/security/encryption";
import { loginSchema } from "@/lib/validation/schemas";
import { UnauthorizedError } from "@/lib/security/errors";

const providers = [
  Credentials({
    name: "credentials",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials) {
      const parsed = loginSchema.safeParse(credentials);
      if (!parsed.success) return null;

      const user = await prisma.user.findUnique({
        where: { email: parsed.data.email },
      });

      if (!user || !user.passwordHash) return null;

      const isValid = await bcrypt.compare(parsed.data.password, user.passwordHash);
      if (!isValid) return null;

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        image: user.image,
      };
    },
  }),
  ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
    ? [
        Google({
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
          authorization: {
            params: {
              scope:
                "openid email profile https://www.googleapis.com/auth/gmail.readonly",
              access_type: "offline",
              prompt: "consent",
            },
          },
        }),
      ]
    : []),
];

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers,
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "google" && user.email) {
        const normalizedEmail = user.email.toLowerCase();
        const tokenData = {
          ...(account.access_token
            ? { encryptedGoogleAccessToken: encryptSecret(account.access_token) }
            : {}),
          ...(account.refresh_token
            ? { encryptedGoogleRefreshToken: encryptSecret(account.refresh_token) }
            : {}),
          ...(account.expires_at
            ? { googleTokenExpiresAt: new Date(account.expires_at * 1000) }
            : {}),
        };

        const existing = await prisma.user.findUnique({
          where: { email: normalizedEmail },
        });
        if (!existing) {
          await prisma.user.create({
            data: {
              name: user.name ?? "User",
              email: normalizedEmail,
              image: user.image,
              ...tokenData,
              preferences: {
                create: { currency: "INR", theme: "system", timezone: "Asia/Kolkata" },
              },
            },
          });
        } else if (Object.keys(tokenData).length > 0) {
          await prisma.user.update({
            where: { id: existing.id },
            data: tokenData,
          });
        }
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (account?.provider === "google" && (user?.email || token.email)) {
        const email = (user?.email ?? token.email ?? "").toLowerCase();
        const dbUser = await prisma.user.findUnique({
          where: { email },
          select: { id: true },
        });
        if (dbUser) token.id = dbUser.id;
      } else if (user?.id) {
        token.id = user.id;
      } else if (token.email && !token.id) {
        const dbUser = await prisma.user.findUnique({
          where: { email: token.email.toLowerCase() },
          select: { id: true },
        });
        if (dbUser) token.id = dbUser.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = String(token.id);
      }
      return session;
    },
  },
});

export async function requireUser() {
  const session = await auth();
  if (!session?.user?.id) {
    throw new UnauthorizedError("Please sign in to continue");
  }
  return session.user as { id: string; name?: string | null; email?: string | null };
}

