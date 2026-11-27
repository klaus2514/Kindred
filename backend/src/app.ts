
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import session from "express-session";
import passport from "./config/passport.js";

import authRoutes from "./routes/auth.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import reportRoutes from "./routes/report.routes.js";
import presenceRoutes from "./routes/presence.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import discoveryRoutes from "./routes/discovery.routes.js";
import swipeRoutes from "./routes/swipe.routes.js";
import matchRoutes from "./routes/match.routes.js";
import blockRoutes from "./routes/block.routes.js";
import unmatchRoutes from "./routes/unmatch.routes.js";
import messageRoutes from "./routes/message.routes.js";
import privacyRoutes from "./routes/privacy.routes.js";

import communityRoutes from "./routes/community.routes.js";
import groupMessageRoutes from "./routes/groupMessage.routes.js";
import eventRoutes from "./routes/event.routes.js";
import postRoutes from "./routes/post.routes.js";

const app = express();

app.set("trust proxy", 1);

app.use(helmet());

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

if (!process.env.OAUTH_SESSION_SECRET) {
  throw new Error("OAUTH_SESSION_SECRET is missing");
}

app.use(
  session({
    name: "kindred_oauth",
    secret: process.env.OAUTH_SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 10 * 60 * 1000
    }
  })
);

app.use(passport.initialize());

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Welcome to Kindred API",
    version: "1.0.0"
  });
});

app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Kindred backend is running",
    timestamp: new Date().toISOString()
  });
});

// Authentication and user management
app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/privacy", privacyRoutes);

// Discovery, swipes and matching
app.use("/api/discovery", discoveryRoutes);
app.use("/api/swipes", swipeRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/blocks", blockRoutes);
app.use("/api/unmatch", unmatchRoutes);

// One-to-one chat and presence
app.use("/api/messages", messageRoutes);
app.use("/api/presence", presenceRoutes);

// Communities, group conversations and events
app.use("/api/communities", communityRoutes);
app.use("/api/group-messages", groupMessageRoutes);
app.use("/api/events", eventRoutes);

// Social feed
app.use("/api/posts", postRoutes);

// Reports and administration
app.use("/api/reports", reportRoutes);
app.use("/api/admin", adminRoutes);

export default app;
