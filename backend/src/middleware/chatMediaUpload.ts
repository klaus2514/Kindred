import multer from "multer";

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif"
];

const chatMediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 1
  },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      return callback(
        new Error("Only JPEG, PNG, WebP and AVIF images are allowed")
      );
    }

    callback(null, true);
  }
});

export default chatMediaUpload;

export function validateChatMediaSize(
  file: Express.Multer.File
): boolean {
  return (
    file.mimetype.startsWith("image/") &&
    file.size <= MAX_IMAGE_SIZE
  );
}