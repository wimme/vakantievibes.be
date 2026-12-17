// Match the image proxy's cached widths.
const widths = [300, 600, 800, 1000, 1200, 1500, 2000, 3000];
export const cardImageSizes = '(max-width: 700px) calc(100vw - 40px), (max-width: 1240px) calc(33.3333vw - 48px), 366px';

export function proxyImageUrl(src: string, width: number) {
  const url = new URL(src);
  if (url.protocol !== 'https:' || url.hostname !== 'img.vakantievibes.be') {
    throw new Error(`Image is not hosted on the VakantieVibes image proxy: ${src}`);
  }
  url.searchParams.set('w', String(width));
  return url.toString();
}

export function proxyImageSrcset(src: string, imageWidths: readonly number[] = widths) {
  return imageWidths.map((width) => `${proxyImageUrl(src, width)} ${width}w`).join(', ');
}
