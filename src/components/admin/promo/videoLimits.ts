/** Drive imports pass through the protected function; local files stay on the device. */
export const MAX_DRIVE_VIDEO_BYTES = 200 * 1024 * 1024;
export const MAX_LOCAL_VIDEO_BYTES = 250 * 1024 * 1024;
export const DRIVE_SIZE_MESSAGE = "This original is too large for Drive import (200 MB maximum). Open it in Google Drive and download it, then upload a copy under 250 MB here. Compress larger originals first; selecting a short cut does not reduce the original download size.";
export function exceedsDriveVideoLimit(bytes: number) {
  return Number.isFinite(bytes) && bytes > MAX_DRIVE_VIDEO_BYTES;
}
