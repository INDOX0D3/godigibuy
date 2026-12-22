import { imageSize } from "image-size";
import { maxUploadBytes } from "./limits.js";
export function validMedia(bytes, mime) {
  if (!bytes.length || bytes.length > maxUploadBytes) return false;
  if (mime === "application/pdf")
    return bytes.subarray(0,5).toString() === "%PDF-" && bytes.subarray(-1024).includes("%%EOF");
  const expected = {"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[mime];
  if (!expected) return false;
  try {
    const {type,width,height} = imageSize(bytes);
    return type === expected && width > 0 && height > 0 && width * height <= 40000000;
  } catch { return false; }
}
