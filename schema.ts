import { z } from "zod";

export const imageMetadataSchema = z.object({
  name: z.string(),
  type: z.string(),
  size: z.number(),
  width: z.number(),
  height: z.number(),
});

export const imageProcessingSettingsSchema = z.object({
  quality: z.number().min(10).max(100).default(100),
  format: z.enum(["jpeg", "png", "webp", "ico"]).default("jpeg"),
  width: z.number().positive(),
  height: z.number().positive(),
  maintainAspectRatio: z.boolean().default(true),
  crop: z.object({
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
  }).optional(),
  outputFilename: z.string().default("processed-image"),
});

export type ImageMetadata = z.infer<typeof imageMetadataSchema>;
export type ImageProcessingSettings = z.infer<typeof imageProcessingSettingsSchema>;
