/** Turns a picture an admin picked into the PNG the branding keeps: small, and drawn afresh, so an SVG's scripts and a photo's hidden data stay behind. */
const MAX_BYTES = 280_000;
const BOX = { logo: { w: 1200, h: 168 }, icon: { w: 512, h: 512 } } as const;

export async function brandPng(file: File, kind: keyof typeof BOX): Promise<{ base64: string; url: string }> {
  const source = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((done, fail) => {
      img.onload = () => done();
      img.onerror = () => fail(new Error("That file isn't a picture this browser can open. Use a PNG, SVG, JPEG or WebP."));
      img.src = source;
    });
    const box = BOX[kind];
    // An SVG that doesn't say its size has none here.
    const w = img.naturalWidth || box.w;
    const h = img.naturalHeight || box.h;
    const drawn = /svg/i.test(file.type);
    let scale = Math.min(box.w / w, box.h / h, drawn ? Infinity : 1);
    for (let tries = 0; tries < 8; tries++, scale *= 0.8) {
      const [iw, ih] = [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
      const canvas = document.createElement("canvas");
      // An icon is always square: one that isn't is centred, never stretched or cut.
      canvas.width = kind === "icon" ? Math.max(iw, ih) : iw;
      canvas.height = kind === "icon" ? Math.max(iw, ih) : ih;
      canvas.getContext("2d")!.drawImage(img, (canvas.width - iw) / 2, (canvas.height - ih) / 2, iw, ih);
      const url = canvas.toDataURL("image/png");
      const base64 = url.slice(url.indexOf(",") + 1);
      if (base64.length * 0.75 <= MAX_BYTES) return { base64, url };
    }
    throw new Error("That picture is too detailed to use. Try a simpler one.");
  } finally {
    URL.revokeObjectURL(source);
  }
}
