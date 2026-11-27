
import type { Request, Response } from "express";
import mongoose from "mongoose";
import { Readable } from "stream";

import User from "../models/User.js";
import cloudinary from "../config/cloudinary.js";

const MAX_PHOTOS = 6;

function getUserId(req: Request): string | null {
  const id = req.auth?.id;

  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }

  return id;
}

function getPhotoId(photo: unknown): string {
  const id = (photo as { _id?: unknown })._id;
  return id ? String(id) : "";
}

function ensurePrimaryPhoto(user: InstanceType<typeof User>) {
  if (user.photos.length === 0) return;

  const primaryPhotos = user.photos.filter(
    (photo) => photo.isPrimary
  );

  if (primaryPhotos.length === 0) {
    user.photos[0].isPrimary = true;
    return;
  }

  if (primaryPhotos.length > 1) {
    let foundPrimary = false;

    user.photos.forEach((photo) => {
      if (photo.isPrimary && !foundPrimary) {
        foundPrimary = true;
      } else {
        photo.isPrimary = false;
      }
    });
  }
}

function uploadToCloudinary(
  buffer: Buffer,
  userId: string
): Promise<{ url: string; publicId: string }> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `kindred/users/${userId}/photos`,
        resource_type: "image",
        transformation: [
          { width: 1200, height: 1600, crop: "limit" },
          { quality: "auto" },
          { fetch_format: "auto" },
        ],
      },
      (error, result) => {
        if (error || !result) {
          return reject(error || new Error("Image upload failed"));
        }

        resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    Readable.from(buffer).pipe(stream);
  });
}

async function deleteFromCloudinary(publicId: string): Promise<void> {
  const result = await cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    invalidate: true,
  });

  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary deletion failed: ${result.result}`);
  }
}

// POST /api/profile/photos
export async function uploadProfilePhotos(
  req: Request,
  res: Response
) {
  const uploadedPublicIds: string[] = [];

  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication",
      });
    }

    const files = req.files as Express.Multer.File[] | undefined;

    if (!files || files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please select at least one photo",
      });
    }

    if (files.length > MAX_PHOTOS) {
      return res.status(400).json({
        success: false,
        message: `You can upload a maximum of ${MAX_PHOTOS} photos at once`,
      });
    }

    const invalidFile = files.some(
      (file) =>
        !file.mimetype?.startsWith("image/") ||
        !file.buffer ||
        file.buffer.length === 0
    );

    if (invalidFile) {
      return res.status(400).json({
        success: false,
        message: "All uploaded files must be valid images",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const remainingSlots = MAX_PHOTOS - user.photos.length;

    if (files.length > remainingSlots) {
      return res.status(400).json({
        success: false,
        message: `You can upload ${remainingSlots} more photo(s)`,
        remainingSlots,
      });
    }

    ensurePrimaryPhoto(user);

    const uploadedPhotos = [];

    for (const file of files) {
      const uploaded = await uploadToCloudinary(file.buffer, userId);

      uploadedPublicIds.push(uploaded.publicId);

      const shouldBePrimary: boolean =
  user.photos.length === 0 &&
  uploadedPhotos.length === 0;

uploadedPhotos.push({
  ...uploaded,
  isPrimary: shouldBePrimary,
  order: user.photos.length + uploadedPhotos.length,
});
    }

    user.photos.push(...uploadedPhotos);

    await user.save();

    return res.status(201).json({
      success: true,
      message: "Profile photos uploaded successfully",
      photos: user.photos,
    });
  } catch (error) {
    console.error("Photo upload error:", error);

    // Remove successfully uploaded Cloudinary images if the
    // complete upload/database operation failed.
    await Promise.allSettled(
      uploadedPublicIds.map((id) => deleteFromCloudinary(id))
    );

    return res.status(500).json({
      success: false,
      message: "Unable to upload profile photos",
    });
  }
}

// PATCH /api/profile/photos/:photoId/primary
export async function setPrimaryPhoto(
  req: Request,
  res: Response
) {
  try {
    const userId = getUserId(req);
    const photoId = String(req.params.photoId ?? "");

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(photoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid photo ID",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const photoExists = user.photos.some(
      (photo) => getPhotoId(photo) === photoId
    );

    if (!photoExists) {
      return res.status(404).json({
        success: false,
        message: "Photo not found in your profile",
      });
    }

    user.photos.forEach((photo) => {
      photo.isPrimary = getPhotoId(photo) === photoId;
    });

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Primary photo updated successfully",
      photos: user.photos,
    });
  } catch (error) {
    console.error("Set primary photo error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update primary photo",
    });
  }
}

// DELETE /api/profile/photos/:photoId
export async function deleteProfilePhoto(
  req: Request,
  res: Response
) {
  try {
    const userId = getUserId(req);
    const photoId = String(req.params.photoId ?? "");

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(photoId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid photo ID",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const photoIndex = user.photos.findIndex(
      (item) => getPhotoId(item) === photoId
    );

    if (photoIndex === -1) {
      return res.status(404).json({
        success: false,
        message: "Photo not found in your profile",
      });
    }

    const photo = user.photos[photoIndex];
    const publicId = photo.publicId;

    // Update MongoDB first. This avoids keeping a database
    // reference to a Cloudinary image that was already deleted.
    user.photos.splice(photoIndex, 1);

    user.photos.forEach((item, index) => {
      item.order = index;
    });

    ensurePrimaryPhoto(user);

    await user.save();

    // Cloudinary cleanup happens after the database update.
    // If cleanup fails, the photo is already removed from the
    // user's profile and can no longer be displayed there.
    let cloudinaryCleanupPending = false;

    if (publicId) {
      try {
        await deleteFromCloudinary(publicId);
      } catch (cloudinaryError) {
        cloudinaryCleanupPending = true;

        console.error(
          "Cloudinary photo cleanup failed:",
          cloudinaryError
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: cloudinaryCleanupPending
        ? "Photo removed from your profile. Cloudinary cleanup is pending."
        : "Photo deleted successfully",
      cloudinaryCleanupPending,
      photos: user.photos,
    });
  } catch (error) {
    console.error("Delete photo error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete photo",
    });
  }
}

// PATCH /api/profile/photos/reorder
export async function reorderProfilePhotos(
  req: Request,
  res: Response
) {
  try {
    const userId = getUserId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication",
      });
    }

    const { photoIds } = req.body;

    if (!Array.isArray(photoIds)) {
      return res.status(400).json({
        success: false,
        message: "photoIds must be an array",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const existingIds = user.photos.map(
      (photo) => getPhotoId(photo)
    );

    const validPhotoIds =
      photoIds.length === existingIds.length &&
      new Set(photoIds).size === existingIds.length &&
      photoIds.every(
        (id: unknown) =>
          typeof id === "string" &&
          mongoose.Types.ObjectId.isValid(id) &&
          existingIds.includes(id)
      );

    if (!validPhotoIds) {
      return res.status(400).json({
        success: false,
        message: "Provide every existing photo ID exactly once",
      });
    }

    const reorderedPhotos = photoIds.map(
      (id: string, index: number) => {
        const photo = user.photos.find(
          (item) => getPhotoId(item) === id
        );

        if (!photo) {
          throw new Error("Photo not found during reordering");
        }

        photo.order = index;

        return photo;
      }
    );

    user.photos.splice(
      0,
      user.photos.length,
      ...reorderedPhotos
    );

    // Reordering changes display order, not which photo is primary.
    ensurePrimaryPhoto(user);

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Photos reordered successfully",
      photos: user.photos,
    });
  } catch (error) {
    console.error("Reorder photos error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to reorder photos",
    });
  }
}
