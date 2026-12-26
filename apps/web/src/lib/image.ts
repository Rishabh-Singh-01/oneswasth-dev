/** Long enough to read a handwritten prescription, at a tenth of the size of a phone's photo. */
const MAX_EDGE = 2000;
const QUALITY = 0.85;

/**
 * A photo as a JPEG of a sensible size, the right way up. Drawing it again also leaves out what the
 * camera wrote into the file, such as where it was taken. Throws if the browser cannot read it.
 */
export async function toJpeg(photo: Blob): Promise<Blob> {
  const image = await createImageBitmap(photo, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("No canvas");
  }
  // A JPEG has no transparency: without this a transparent PNG would turn black.
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No JPEG"))),
      "image/jpeg",
      QUALITY,
    ),
  );
}
