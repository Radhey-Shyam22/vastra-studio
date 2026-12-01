export async function fileToResizedDataUrl(
  file: File,
  maxDimension = 1024,
): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth, naturalHeight } = img;
      if (!naturalWidth || !naturalHeight) {
        resolve(rawDataUrl);
        return;
      }
      const scale = Math.min(1, maxDimension / Math.max(naturalWidth, naturalHeight));
      const targetW = Math.round(naturalWidth * scale);
      const targetH = Math.round(naturalHeight * scale);
      if (scale === 1 && file.type === 'image/jpeg' && file.size <= 500 * 1024) {
        resolve(rawDataUrl);
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export async function downloadDataUrlAsFormat(
  sourceUrl: string,
  filename: string,
  format: 'png' | 'jpg',
): Promise<void> {
  let finalHref = sourceUrl;

  if (format === 'jpg' || !sourceUrl.startsWith('data:')) {
    try {
      finalHref = await new Promise<string>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 768;
          canvas.height = img.naturalHeight || 1024;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(sourceUrl);
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
          resolve(canvas.toDataURL(mime, 0.94));
        };
        img.onerror = () => reject(new Error('Image conversion failed'));
        img.src = sourceUrl;
      });
    } catch {
      finalHref = sourceUrl;
    }
  }

  const link = document.createElement('a');
  link.href = finalHref;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
