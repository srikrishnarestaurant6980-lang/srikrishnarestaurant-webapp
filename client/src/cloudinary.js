import { api } from './api';

export async function uploadImage(file) {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file');
  if (file.size > 10 * 1024 * 1024) throw new Error('Image must be 10 MB or smaller');

  const body = new FormData();
  body.append('image', file);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);
  try {
    const result = await api('/admin/images', 'POST', body, { signal: controller.signal });
    if (!result?.url) throw new Error('Upload did not return an image URL');
    return result.url;
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Image upload timed out. Check the server and Cloudinary credentials.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
