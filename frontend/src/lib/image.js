// Shrinks a photo so it can be saved and sent to the AI. The result is a JPEG
// data URL of at most `maxLength` characters (a database record holds 256 KB).
export async function shrinkImage(file, maxLength = 220000) {
  const bitmap = await createImageBitmap(file);
  let side = Math.min(1600, Math.max(bitmap.width, bitmap.height));

  for (;;) {
    const scale = side / Math.max(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.85, 0.7, 0.55]) {
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.length <= maxLength) return url;
    }
    side = Math.round(side * 0.8);
  }
}
