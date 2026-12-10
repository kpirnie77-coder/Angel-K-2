/**
 * Reads an image's real format, size and animation from its bytes (never from
 * the URL or Content-Type, which websites often get wrong). Supports PNG
 * (incl. APNG), JPEG, GIF and WebP. SVG is refused: served from our own domain
 * it could carry scripts, and it has no reliable pixel size.
 */
export type ImageInfo = { type: "png" | "jpeg" | "gif" | "webp"; width: number; height: number; animated: boolean };

export const LOGO_MIN_PX = 200;
export const LOGO_MAX_BYTES = 1_500_000;

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

function png(b: Uint8Array): ImageInfo | null {
  if (b.length < 24 || ascii(b, 1, 3) !== "PNG" || ascii(b, 12, 4) !== "IHDR") return null;
  let animated = false;
  // An acTL chunk before the image data marks an animated PNG.
  for (let i = 8; i + 8 <= b.length; ) {
    const len = u32be(b, i);
    const kind = ascii(b, i + 4, 4);
    if (kind === "acTL") animated = true;
    if (kind === "IDAT" || kind === "IEND") break;
    i += 12 + len;
  }
  return { type: "png", width: u32be(b, 16), height: u32be(b, 20), animated };
}

function jpeg(b: Uint8Array): ImageInfo | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      i += 2;
      continue;
    }
    const len = u16be(b, i + 2);
    // Start-of-frame markers (baseline, progressive, …) hold the dimensions.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { type: "jpeg", height: u16be(b, i + 5), width: u16be(b, i + 7), animated: false };
    i += 2 + len;
  }
  return null;
}

function gif(b: Uint8Array): ImageInfo | null {
  if (b.length < 13 || ascii(b, 0, 3) !== "GIF") return null;
  const width = u16le(b, 6);
  const height = u16le(b, 8);
  let i = 13;
  if (b[10] & 0x80) i += 3 * (1 << ((b[10] & 7) + 1)); // global colour table
  let frames = 0;
  while (i < b.length) {
    const block = b[i];
    if (block === 0x3b) break; // trailer
    if (block === 0x21) {
      i += 2; // extension: introducer + label, then sub-blocks
      while (i < b.length && b[i] !== 0) i += b[i] + 1;
      i += 1;
    } else if (block === 0x2c) {
      frames++;
      if (frames > 1) break;
      const packed = b[i + 9];
      i += 10;
      if (packed & 0x80) i += 3 * (1 << ((packed & 7) + 1)); // local colour table
      i += 1; // LZW minimum code size
      while (i < b.length && b[i] !== 0) i += b[i] + 1;
      i += 1;
    } else break;
  }
  return { type: "gif", width, height, animated: frames > 1 };
}

function webp(b: Uint8Array): ImageInfo | null {
  if (b.length < 30 || ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 4) !== "WEBP") return null;
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8X") return { type: "webp", animated: Boolean(b[20] & 0x02), width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
  if (chunk === "VP8 ") return { type: "webp", animated: false, width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  if (chunk === "VP8L") {
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
    return { type: "webp", animated: false, width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return null;
}

export function inspectImage(bytes: Uint8Array): ImageInfo | null {
  return png(bytes) ?? jpeg(bytes) ?? gif(bytes) ?? webp(bytes);
}

/** Why a file can't be used as a logo, or null when it can. */
export function logoProblem(bytes: Uint8Array): string | null {
  if (bytes.length > LOGO_MAX_BYTES) return "The file is larger than 1.5 MB.";
  const info = inspectImage(bytes);
  if (!info) return "Not a PNG, JPEG, GIF or WebP image (SVG and icon files aren't accepted).";
  if (info.animated) return "Animated images aren't accepted.";
  if (info.width < LOGO_MIN_PX || info.height < LOGO_MIN_PX) return `Too small (${info.width}×${info.height}); logos must be at least ${LOGO_MIN_PX}×${LOGO_MIN_PX} pixels.`;
  return null;
}

export const MIME: Record<ImageInfo["type"], string> = { png: "image/png", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
