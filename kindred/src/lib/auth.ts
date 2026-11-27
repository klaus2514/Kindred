
import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { connectDB } from "@/lib/mongodb";
import User from "../../src/model/User";

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
  ],

  secret: process.env.NEXTAUTH_SECRET,

  debug: true,

  session: {
    strategy: "jwt",
  },

  pages: {
    signIn: "/login",
  },

  callbacks: {
    async signIn({ user, account }) {
      console.log("AUTH: Google sign-in callback reached");

      try {
        if (!user.email || !account?.providerAccountId) {
          console.error("AUTH: Missing email or Google account ID");
          return false;
        }

        await connectDB();
        console.log("AUTH: MongoDB connected");

        const dbUser = await User.findOneAndUpdate(
          { email: user.email.toLowerCase() },
          {
            $set: {
              googleId: account.providerAccountId,
              name: user.name || "",
              image: user.image || "",
            },
            $setOnInsert: {
              email: user.email.toLowerCase(),
              onboardingCompleted: false,
            },
          },
          {
            upsert: true,
            new: true,
            setDefaultsOnInsert: true,
          }
        );

        if (!dbUser) {
          console.error("AUTH: User was not saved");
          return false;
        }

        user.id = dbUser._id.toString();
        console.log("AUTH: User saved successfully");

        return true;
      } catch (error) {
        console.error("AUTH SIGN-IN ERROR:", error);
        return false;
      }
    },

    async jwt({ token, user }) {
      console.log("AUTH: JWT callback reached");

      if (user?.id) {
        (token as typeof token & { userId?: string }).userId = user.id;
      }

      return token;
    },

    async session({ session, token }) {
      console.log("AUTH: Session callback reached");

      if (session.user) {
        (session.user as typeof session.user & { id?: string }).id =
          String((token as typeof token & { userId?: string }).userId || "");
      }

      return session;
    },
  },
};
