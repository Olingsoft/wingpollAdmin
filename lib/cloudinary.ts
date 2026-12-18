export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  resourceType: "image" | "video" | "raw" | string;
  format?: string;
  bytes: number;
  originalFilename: string;
  duration?: number;
}

/**
 * Uploads any file (video, image, PDF, document) directly to Cloudinary
 * using a server-generated SHA-1 signature from /api/cloudinary/sign.
 */
export async function uploadToCloudinary(
  file: File,
  folder = "wingpoll_tasks",
  onProgress?: (percent: number) => void
): Promise<CloudinaryUploadResult> {
  // 1. Request a signed upload token from our Next.js API route
  const signRes = await fetch("/api/cloudinary/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ folder }),
  });

  if (!signRes.ok) {
    throw new Error("Could not initialize Cloudinary upload signature.");
  }

  const { signature, timestamp, cloudName, apiKey } = await signRes.json();

  // 2. Upload file directly to Cloudinary using resource_type = "auto"
  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("signature", signature);
  formData.append("folder", folder);

  // XHR is used instead of fetch so upload progress events are available
  return await new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`
    );

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      let data: Record<string, unknown> | null = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // fall through to generic error below
      }
      const errorMessage =
        (data?.error as { message?: string } | undefined)?.message;
      if (xhr.status >= 200 && xhr.status < 300 && data && !data.error) {
        resolve({
          secureUrl: String(data.secure_url),
          publicId: String(data.public_id),
          resourceType: String(data.resource_type),
          format: data.format as string | undefined,
          bytes: Number(data.bytes) || file.size,
          originalFilename:
            (data.original_filename as string | undefined) || file.name,
          duration: data.duration as number | undefined,
        });
      } else {
        reject(
          new Error(errorMessage || "Failed to upload file to Cloudinary.")
        );
      }
    };

    xhr.onerror = () =>
      reject(new Error("Network error during Cloudinary upload."));
    xhr.onabort = () => reject(new Error("Upload aborted."));

    xhr.send(formData);
  });
}

/**
 * Formats byte size into human-readable string (e.g., "4.2 MB", "850 KB")
 */
export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

