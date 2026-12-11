import { followUp, InputError } from "./answers";
import sharp from "sharp";
import { maxFileBytes, uploadFields } from "../lib/uploads";

export type Draft = { goal: string; dimensions?: string; notes?: string };
export type Evidence = { label: string; dataUrl: string };
export { InputError };

async function decode(file: File, label: string): Promise<Evidence> {
  if (!file.size || file.size > maxFileBytes)
    throw new InputError(`${label} must be a nonempty image up to 5 MiB.`);
  const format =
    file.type === "image/jpeg"
      ? "jpeg"
      : file.type === "image/png"
        ? "png"
        : null;
  if (!format) throw new InputError(`${label} must be a JPEG or PNG image.`);
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const signature = format === "jpeg" ? "ffd8ff" : "89504e470d0a1a0a";
    if (bytes.subarray(0, signature.length / 2).toString("hex") !== signature)
      throw new Error("Incorrect image signature");
    const image = sharp(bytes, {
      limitInputPixels: 20_000_000,
      failOn: "warning",
    });
    const meta = await image.metadata();
    if (
      meta.format !== format ||
      (meta.pages ?? 1) !== 1 ||
      meta.width > 8192 ||
      meta.height > 8192
    )
      throw new Error("Unsupported image");
    // Force a full decode, apply EXIF orientation and discard original metadata.
    const clean = await image
      .autoOrient()
      .resize({
        width: 2048,
        height: 2048,
        fit: "inside",
        withoutEnlargement: true,
      })
      .flatten({ background: "white" })
      .jpeg({ quality: 90 })
      .toBuffer();
    return {
      label,
      dataUrl: "data:image/jpeg;base64," + clean.toString("base64"),
    };
  } catch {
    throw new InputError(
      `${label} could not be read. Use a valid JPEG or PNG up to 20 megapixels and 8,192 pixels per side.`,
    );
  }
}

export async function submission(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  const multipart = /^multipart\/form-data\s*;/i.test(contentType);
  const limit = 64 * 1024 + (multipart ? 2 * maxFileBytes : 0);
  let size = 0;
  const tooLarge = new InputError(
    "Submission too large. Use up to 5 MiB per image and 2,000 characters per field.",
  );
  if (Number(request.headers.get("content-length")) > limit) throw tooLarge;
  // Bound chunked requests before the multipart parser buffers the body.
  const body = request.body?.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > limit) throw tooLarge;
        controller.enqueue(chunk);
      },
    }),
  );
  const payload = new Response(body, {
    headers: { "content-type": contentType },
  });
  const files = new Map<string, File>();
  let draft;
  if (multipart) {
    const form = await payload.formData();
    const fields = new Map<string, FormDataEntryValue>();
    for (const [key, file] of form) {
      if (fields.has(key) || files.has(key))
        throw new InputError("Submit each field only once.");
      if (!Object.hasOwn(uploadFields, key)) {
        fields.set(key, file);
        continue;
      }
      if (!(file instanceof File))
        throw new InputError("Choose a JPEG or PNG file for each upload.");
      files.set(key, file);
    }
    if (fields.has("evaluation")) {
      const data = fields.get("evaluation");
      if (
        fields.size !== 1 ||
        typeof data !== "string" ||
        Buffer.byteLength(data) > 65536
      )
        throw tooLarge;
      draft = JSON.parse(data);
      if (!draft?.originalInputs)
        throw new InputError("Include the original room details.");
    } else draft = Object.fromEntries(fields);
  } else {
    draft = await payload.json();
  }
  const update =
    draft?.originalInputs !== undefined ? followUp(draft) : undefined;
  if (update) draft = draft.originalInputs;
  if (typeof draft?.goal !== "string" || !draft.goal.trim())
    throw new InputError("Describe what you want to check.");
  if (
    Object.entries(draft).some(
      ([key, value]) =>
        !["goal", "dimensions", "notes"].includes(key) ||
        typeof value !== "string" ||
        value.length > 2000,
    )
  )
    throw new InputError("Use only text fields up to 2,000 characters each.");

  const images: Evidence[] = [];
  for (const [key, label] of Object.entries(uploadFields)) {
    const file = files.get(key);
    if (file) images.push(await decode(file, label));
  }
  return { draft: draft as Draft, images, update };
}
