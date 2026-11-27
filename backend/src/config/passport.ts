
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";

export interface GoogleIdentity {
  googleId: string;
  email: string;
  name: string;
  image: string;
}

const clientID = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
const callbackURL = process.env.GOOGLE_CALLBACK_URL;

if (!clientID || !clientSecret || !callbackURL) {
  throw new Error("Google OAuth environment variables are missing");
}

passport.use(
  new GoogleStrategy(
    {
      clientID,
      clientSecret,
      callbackURL,
      scope: ["profile", "email"],
      state: true
    },
    (_accessToken, _refreshToken, profile, done) => {
      try {
        const email = profile.emails?.[0]?.value?.toLowerCase();
        const verified = (
          profile._json as { email_verified?: boolean }
        ).email_verified;

        if (!email || verified !== true) {
          return done(null, false, {
            message: "A verified Google email is required"
          });
        }

        const identity: GoogleIdentity = {
          googleId: profile.id,
          email,
          name: profile.displayName || "Kindred Member",
          image: profile.photos?.[0]?.value || ""
        };

        return done(null, identity);
      } catch (error) {
        return done(error as Error);
      }
    }
  )
);

export default passport;
