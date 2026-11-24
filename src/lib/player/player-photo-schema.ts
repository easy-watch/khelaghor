import { z } from "zod";

export const ALLOWED_PHOTO_MIME_TYPES = [
  "image/webp",
  "image/jpeg",
  "image/png",
] as const;

export type AllowedPhotoMimeType = (typeof ALLOWED_PHOTO_MIME_TYPES)[number];

export const MAX_PHOTO_UPLOAD_BYTES = 500 * 1024; // 500 KB limit for direct R2 presigned upload
export const MAX_INPUT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB max input file size before client compression

export const PlayerPhotoPresignSchema = z.object({
  playerId: z.string().min(1, "খেলোয়াড় আইডি আবশ্যক"),
  contentType: z.enum(ALLOWED_PHOTO_MIME_TYPES, {
    message: "শুধুমাত্র WebP, JPEG বা PNG ফরম্যাটের ছবি গ্রহণযোগ্য",
  }),
  fileSize: z
    .number()
    .int()
    .positive("ফাইলের সাইজ অবশ্যই ধনাত্মক হতে হবে")
    .max(
      MAX_PHOTO_UPLOAD_BYTES,
      "কম্প্রেসড ছবির সাইজ সর্বোচ্চ ৫০০ KB হতে পারে"
    ),
  teamJoinCode: z.string().trim().optional(),
});

export type PlayerPhotoPresignInput = z.infer<typeof PlayerPhotoPresignSchema>;

export const SavePlayerPhotoSchema = z.object({
  photoUrl: z
    .string()
    .url("সঠিক ছবির URL দিন")
    .max(500, "URL সর্বোচ্চ ৫০০ অক্ষর")
    .nullable()
    .optional(),
  teamJoinCode: z.string().trim().optional(),
});

export type SavePlayerPhotoInput = z.infer<typeof SavePlayerPhotoSchema>;
