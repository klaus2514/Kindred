      user.email,
      "user"
    );

    setAuthCookie(res, token);

    return res.redirect(
      frontendUrl(
        user.onboardingCompleted ? "/discover" : "/onboarding"
      )
    );
  } catch (error) {
    console.error("Google login error:", error);

    return res.redirect(
      frontendUrl("/login?error=google_auth_failed")
    );
  }
}

// POST /api/auth/logout
export async function logout(
  _req: Request,
  res: Response
) {
  clearAuthCookie(res);

  return res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
}

// GET /api/auth/me
export async function getCurrentSession(
  req: Request,
  res: Response
) {
  try {
    const auth = req.auth;

    if (
      !auth?.id ||
      !mongoose.Types.ObjectId.isValid(auth.id)
    ) {
      clearAuthCookie(res);

      return res.status(401).json({
        success: false,
        message: "Not authenticated",
      });
    }

    if (auth.role !== "user") {
      const admin = await Admin.findById(auth.id).select("-__v");

      if (
        !admin ||
        !admin.isActive ||
        admin.role !== auth.role
      ) {
        clearAuthCookie(res);

        return res.status(401).json({
          success: false,
          message: "Session is no longer valid",
        });
      }

      return res.status(200).json({
        success: true,
        role: admin.role,
        admin,
      });
    }

    const user = await User.findById(auth.id).select("+passwordHash");

    if (!user || !user.isActive) {
      clearAuthCookie(res);

      return res.status(401).json({
        success: false,
        message: "Session is no longer valid",
      });
    }

    return res.status(200).json({
      success: true,
      role: "user",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        image: user.image,
        onboardingCompleted: user.onboardingCompleted,
        hasPassword: Boolean(user.passwordHash),
      },
    });
  } catch (error) {
    console.error("Get current session error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve session",
    });
  }
}
