import { ogImage, ogSize } from '@pillar/core/og';
import { APP } from '@/lib/app';
export const size = ogSize;
export const contentType = 'image/png';
export const alt = `${APP.name}: ${APP.tagline}`;
export default function Image() {
  return ogImage(APP);
}
