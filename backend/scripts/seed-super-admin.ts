
import "dotenv/config";
import mongoose from "mongoose";
import Admin from "../src/models/Admin.js";

async function seedSuperAdmin() {
  try {
    const mongoUri = process.env.MONGODB_URI;
    const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
    const name = process.env.SUPER_ADMIN_NAME?.trim();

    if (!mongoUri || !email || !name) {
      throw new Error(
        "MONGODB_URI, SUPER_ADMIN_EMAIL and SUPER_ADMIN_NAME are required"
      );
    }

    await mongoose.connect(mongoUri);
    console.log("Connected to MongoDB");

    const existingAdmin = await Admin.findOne({ email });

    if (existingAdmin) {
      if (existingAdmin.role !== "super_admin") {
        throw new Error(
          "This email already belongs to an admin with another role. Refusing to promote automatically."
        );
      }

      console.log("Super Admin already exists:", existingAdmin.email);
      return;
    }

    const admin = await Admin.create({
      email,
      name,
      role: "super_admin",
      isActive: true
    });

    console.log("Super Admin created successfully:");
    console.log({
      email: admin.email,
      role: admin.role,
      id: admin._id.toString()
    });
  } catch (error) {
    console.error("Super Admin seeding failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedSuperAdmin();
