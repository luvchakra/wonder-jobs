import { iconImage } from "@/server/brandMark";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

/** Browser-tab favicon: the product's mark on white, like the app icon. */
export default function Icon() {
  return iconImage(32, 26, { radius: 7 });
}
