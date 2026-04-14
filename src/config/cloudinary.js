// ============================================================
//  CLOUDINARY CONFIGURATION  (Free tier — no billing needed)
//  10 GB free storage, no credit card required
//
//  SETUP STEPS:
//  1. Go to https://cloudinary.com and sign up free
//  2. After login, your Dashboard shows your Cloud Name
//  3. Go to Settings → Upload → Upload Presets
//  4. Click "Add upload preset"
//     - Signing Mode: Unsigned
//     - Folder: darasgah-submissions  (optional)
//     - Save it — copy the preset name
//  5. Paste your Cloud Name and Preset Name below
// ============================================================

export const CLOUDINARY_CLOUD_NAME = 'dh0hwuj3i';   // e.g. 'darasgah123'
export const CLOUDINARY_UPLOAD_PRESET = 'darasgah_present'; // e.g. 'darasgah_unsigned'

// Upload a single file (image or video) to Cloudinary
// Returns { url, type }
export async function uploadToCloudinary(asset, onProgress) {
  const isVideo = asset.type === 'video';
  const resourceType = isVideo ? 'video' : 'image';

  const formData = new FormData();
  formData.append('file', {
    uri:  asset.uri,
    type: isVideo ? 'video/mp4' : 'image/jpeg',
    name: `upload_${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`,
  });
  formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  formData.append('folder', 'darasgah-submissions');

  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`;

  // Use XMLHttpRequest for upload progress tracking
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.round((event.loaded / event.total) * 100);
        onProgress(pct);
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status === 200) {
        const response = JSON.parse(xhr.responseText);
        resolve({
          url:  response.secure_url,
          type: isVideo ? 'video' : 'image',
        });
      } else {
        reject(new Error(`Upload failed: ${xhr.status}`));
      }
    });

    xhr.addEventListener('error', () => reject(new Error('Network error during upload')));

    xhr.open('POST', endpoint);
    xhr.send(formData);
  });
}
