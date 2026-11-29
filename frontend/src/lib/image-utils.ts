/**
 * Image optimization utilities for Oceanic Tools Monger
 * Dynamically resizes, compresses, and optimizes delivery for Cloudinary, Unsplash, and standard images.
 */

export interface ImageOptimizationOptions {
  width?: number;
  height?: number;
  quality?: "auto" | number;
  crop?: "fill" | "limit" | "fit" | "scale";
  format?: "auto" | "webp" | "avif" | "jpg" | "png";
}

/**
 * Transforms an image URL to deliver optimized dimensions, modern format (AVIF/WebP),
 * and automatic compression quality.
 */
export function getOptimizedImageUrl(
  url?: string | null,
  options: ImageOptimizationOptions = {}
): string {
  if (!url || typeof url !== "string") return "";

  const {
    width = 500,
    height = 500,
    quality = "auto",
    crop = "limit",
    format = "auto",
  } = options;

  // Cloudinary Optimization
  if (url.includes("res.cloudinary.com") && url.includes("/upload/")) {
    // Check if URL already has transformations
    const uploadIndex = url.indexOf("/upload/");
    const prefix = url.substring(0, uploadIndex + 8);
    const suffix = url.substring(uploadIndex + 8);

    // If already has transformation parameters right after /upload/, avoid duplicating
    if (/^[a-z]_[a-z0-9_-]+(,[a-z]_[a-z0-9_-]+)*\//.test(suffix)) {
      return url;
    }

    const transformParams = [
      `w_${width}`,
      `h_${height}`,
      `c_${crop}`,
      `f_${format}`,
      `q_${quality}`,
    ].join(",");

    return `${prefix}${transformParams}/${suffix}`;
  }

  // Unsplash Optimization
  if (url.includes("images.unsplash.com")) {
    try {
      const parsed = new URL(url);
      parsed.searchParams.set("w", String(width));
      parsed.searchParams.set("h", String(height));
      parsed.searchParams.set("fit", "crop");
      parsed.searchParams.set("auto", "format");
      parsed.searchParams.set("q", "80");
      return parsed.toString();
    } catch {
      return url;
    }
  }

  return url;
}
