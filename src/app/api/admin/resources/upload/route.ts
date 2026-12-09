import { NextResponse, type NextRequest } from "next/server";

import { writeAdminAuditLog } from "@/lib/admin";
import { ApiFailure, withAdmin } from "@/lib/api-route";
import { RESOURCE_BUCKET, resourceStoragePath } from "@/lib/resource-storage";

export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

/*
 * Allowed files, by extension. The stored content type comes from this
 * list, not from the browser: a file named .pdf but sent as image/png
 * used to be served as an image.
 */
const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};
const BROWSER_TYPES = new Set([...Object.values(TYPES), "application/octet-stream", ""]);

function extensionOf(fileName: string) {
  const parts = fileName.toLowerCase().split(".");
  return parts.length < 2 ? "" : parts[parts.length - 1];
}

// The old version cut long names at 120 characters, which could cut off
// the extension too. Shorten the base name instead.
function safeFileName(fileName: string, extension: string) {
  const base = fileName
    .slice(0, fileName.length - extension.length - 1)
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 100);
  return `${base || "resource"}.${extension}`;
}

/**
 * POST /api/admin/resources/upload  (multipart/form-data: file)
 * Uploads a resource file and returns its public link.
 */
export async function POST(request: NextRequest) {
  return withAdmin("ADMIN_RESOURCE_UPLOAD", async ({ supabase, adminSupabase: db, admin }) => {
    if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("multipart/form-data")) {
      throw new ApiFailure("Send the file as a form upload.", 400);
    }

    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw new ApiFailure("Choose a file to upload.", 400);
    if (file.size === 0) throw new ApiFailure("That file is empty.", 400);
    if (file.size > MAX_FILE_SIZE) throw new ApiFailure("That file is too large. The limit is 20 MB.", 413);

    const extension = extensionOf(file.name);
    const contentType = TYPES[extension];
    if (!contentType) {
      throw new ApiFailure("That file type isn't allowed. Use PDF, Word, PowerPoint, Excel, JPG, PNG, WEBP or GIF.", 400);
    }
    if (!BROWSER_TYPES.has(file.type)) throw new ApiFailure("That file type isn't allowed.", 400);

    // Under the uploading admin's folder, with a unique prefix.
    const filePath = `${admin.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeFileName(file.name, extension)}`;

    const { error: uploadError } = await db.storage
      .from(RESOURCE_BUCKET)
      .upload(filePath, new Uint8Array(await file.arrayBuffer()), { contentType, cacheControl: "3600", upsert: false });
    if (uploadError) {
      console.error("[ADMIN_RESOURCE_UPLOAD] upload failed:", uploadError);
      throw new ApiFailure("The file couldn't be uploaded. Try again.", 502);
    }

    const { data: publicUrl } = db.storage.from(RESOURCE_BUCKET).getPublicUrl(filePath);
    if (!publicUrl?.publicUrl) {
      await db.storage.from(RESOURCE_BUCKET).remove([filePath]);
      throw new ApiFailure("The file was uploaded but has no public link. Try again.", 502);
    }

    await writeAdminAuditLog({
      supabase,
      action: "resource_file.uploaded",
      resourceType: "resource_file",
      resourceId: filePath,
      metadata: { adminUserId: admin.id, name: file.name, size: file.size, contentType },
    });

    return NextResponse.json(
      {
        message: "File uploaded.",
        file: { name: file.name, path: filePath, url: publicUrl.publicUrl, size: file.size, type: contentType },
      },
      { status: 201 },
    );
  });
}

/*
 * DELETE /api/admin/resources/upload  { url }
 *
 * Removes a file this admin just uploaded when saving the resource that
 * was meant to use it failed, so failed saves don't leave orphans. Only
 * files in this admin's own folder that no resource uses can go.
 */
export async function DELETE(request: NextRequest) {
  return withAdmin("ADMIN_RESOURCE_UPLOAD_DELETE", async ({ adminSupabase: db, admin }) => {
    const body = await request.json().catch(() => null);
    const url = body && typeof body.url === "string" ? body.url : "";
    const path = resourceStoragePath(url);
    if (!path || !path.startsWith(`${admin.id}/`)) throw new ApiFailure("Invalid file.", 400);

    const { count, error } = await db.from("resources").select("id", { count: "exact", head: true }).eq("file_url", url);
    if (error) throw error;
    if ((count ?? 0) > 0) return { removed: false };

    const { error: removeError } = await db.storage.from(RESOURCE_BUCKET).remove([path]);
    if (removeError) {
      console.error("[ADMIN_RESOURCE_UPLOAD_DELETE]", removeError);
      throw new ApiFailure("The file couldn't be removed.", 502);
    }
    return { removed: true };
  });
}
