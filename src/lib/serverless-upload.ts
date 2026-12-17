import { randomUUID } from "crypto";
import fs from "fs/promises";
import path from "path";
import sharp from "sharp";
import { UTApi } from "uploadthing/server";
import { prisma } from "@/lib/prisma";

const utapi = process.env.UPLOADTHING_TOKEN ? new UTApi() : null;

export async function uploadAvatarServerlessSafe(params: {
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
}): Promise<{ url: string; localFilePath: string | null }> {
  const { bytes, filename, mimeType } = params;

  if (utapi) {
    try {
      const file = new File([Buffer.from(bytes)], filename, { type: mimeType });
      const res = await utapi.uploadFiles(file);
      const uploadedUrl = res.data?.ufsUrl || res.data?.url;
      if (uploadedUrl) {
        return { url: uploadedUrl, localFilePath: null };
      }
    } catch (err) {
      console.warn("[Upload] UploadThing avatar upload failed, attempting fallback:", err);
    }
  }

  try {
    const uploadsDir = path.join(process.cwd(), "public", "uploads", "avatars");
    await fs.mkdir(uploadsDir, { recursive: true });
    const filePath = path.join(uploadsDir, filename);
    await fs.writeFile(filePath, Buffer.from(bytes), { flag: "wx" });
    return { url: `/uploads/avatars/${filename}`, localFilePath: filePath };
  } catch (fsErr) {
    const errCode =
      fsErr instanceof Error && "code" in fsErr ? String((fsErr as { code?: unknown }).code) : "";
    if (errCode !== "EROFS" && errCode !== "EACCES") {
      throw fsErr;
    }
  }

  // Read-only serverless filesystem fallback without UploadThing: compact 256x256 WebP Data URI
  const optimized = await sharp(Buffer.from(bytes))
    .rotate()
    .resize(256, 256, { fit: "cover" })
    .webp({ quality: 80 })
    .toBuffer();

  return {
    url: `data:image/webp;base64,${optimized.toString("base64")}`,
    localFilePath: null,
  };
}

export async function uploadCircularServerlessSafe(params: {
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
}): Promise<string> {
  const { bytes, filename, mimeType } = params;

  if (utapi) {
    try {
      const file = new File([Buffer.from(bytes)], filename, { type: mimeType });
      const res = await utapi.uploadFiles(file);
      const uploadedUrl = res.data?.ufsUrl || res.data?.url;
      if (uploadedUrl) {
        return uploadedUrl;
      }
    } catch (err) {
      console.warn("[Upload] UploadThing circular upload failed, attempting fallback:", err);
    }
  }

  try {
    const uploadsDir = path.join(process.cwd(), "public", "uploads", "circulars");
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, filename), Buffer.from(bytes));
    return `/uploads/circulars/${filename}`;
  } catch (fsErr) {
    const errCode =
      fsErr instanceof Error && "code" in fsErr ? String((fsErr as { code?: unknown }).code) : "";
    if (errCode !== "EROFS" && errCode !== "EACCES") {
      throw fsErr;
    }
  }

  // Serverless read-only FS fallback: persist binary payload in PostgreSQL News store
  const assetId = `${Date.now()}-${randomUUID()}`;
  const slug = `__circular_blob:${assetId}__`;
  await prisma.news.create({
    data: {
      title: `Circular Asset (${filename})`,
      slug,
      content: JSON.stringify({
        filename,
        mimeType,
        base64: Buffer.from(bytes).toString("base64"),
      }),
      published: false,
      publishedAt: new Date(),
    },
  });

  return `/api/circulars/asset/${assetId}`;
}
