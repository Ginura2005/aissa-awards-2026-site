/**
 * Cloudinary unsigned upload utility.
 * Uploads images directly from the browser to Cloudinary (no backend needed).
 * Free tier: 25 credits/month (~25GB storage + 25GB bandwidth).
 */

const CLOUD_NAME = (import.meta as any).env?.VITE_CLOUDINARY_CLOUD_NAME || '';
const UPLOAD_PRESET = (import.meta as any).env?.VITE_CLOUDINARY_UPLOAD_PRESET || 'aissa_unsigned';

export interface CloudinaryUploadResult {
  success: boolean;
  url: string;
  error?: string;
}

/**
 * Upload a File object to Cloudinary.
 * @param file - The image file to upload
 * @param folder - Cloudinary folder name (e.g. 'aissa-awards', 'profiles', 'logos')
 * @param onProgress - Optional progress callback (0-100)
 */
export async function uploadToCloudinary(
  file: File,
  folder: string = 'aissa-awards',
  onProgress?: (pct: number) => void
): Promise<CloudinaryUploadResult> {
  if (!CLOUD_NAME) {
    return { success: false, url: '', error: 'Cloudinary is not configured. Set VITE_CLOUDINARY_CLOUD_NAME in your .env file.' };
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', UPLOAD_PRESET);
  formData.append('folder', folder);

  try {
    const xhr = new XMLHttpRequest();

    const result = await new Promise<CloudinaryUploadResult>((resolve) => {
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable && onProgress) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      });

      xhr.addEventListener('load', () => {
        try {
          const data = JSON.parse(xhr.responseText);
          if (data.secure_url) {
            resolve({ success: true, url: data.secure_url });
          } else {
            resolve({ success: false, url: '', error: data.error?.message || 'Upload failed. Check your Cloudinary upload preset.' });
          }
        } catch {
          resolve({ success: false, url: '', error: 'Failed to parse Cloudinary response.' });
        }
      });

      xhr.addEventListener('error', () => {
        resolve({ success: false, url: '', error: 'Network error during upload.' });
      });

      xhr.open('POST', `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`);
      xhr.send(formData);
    });

    return result;
  } catch (err: any) {
    return { success: false, url: '', error: err.message || 'Upload failed.' };
  }
}
