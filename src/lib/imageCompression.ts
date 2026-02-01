/**
 * Ultra-lightweight image compression for profile pictures
 * Compresses images to ~50KB max for minimal server costs
 */

export interface CompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  outputType?: 'image/jpeg' | 'image/webp';
}

const DEFAULT_OPTIONS: CompressionOptions = {
  maxWidth: 200,
  maxHeight: 200,
  quality: 0.6, // Low quality for small file size
  outputType: 'image/webp' // WebP is much smaller
};

/**
 * Compress an image file to a much smaller size
 * @param file - The image file to compress
 * @param options - Compression options
 * @returns Promise<Blob> - The compressed image as a Blob
 */
export async function compressImage(
  file: File,
  options: CompressionOptions = {}
): Promise<Blob> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  
  return new Promise((resolve, reject) => {
    const img = new Image();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    if (!ctx) {
      reject(new Error('Could not get canvas context'));
      return;
    }

    img.onload = () => {
      // Calculate new dimensions maintaining aspect ratio
      let { width, height } = img;
      const maxW = opts.maxWidth!;
      const maxH = opts.maxHeight!;
      
      if (width > height) {
        if (width > maxW) {
          height = Math.round((height * maxW) / width);
          width = maxW;
        }
      } else {
        if (height > maxH) {
          width = Math.round((width * maxH) / height);
          height = maxH;
        }
      }
      
      canvas.width = width;
      canvas.height = height;
      
      // Draw and compress
      ctx.drawImage(img, 0, 0, width, height);
      
      canvas.toBlob(
        (blob) => {
          if (blob) {
            console.log(`[ImageCompression] Compressed from ${(file.size / 1024).toFixed(1)}KB to ${(blob.size / 1024).toFixed(1)}KB`);
            resolve(blob);
          } else {
            reject(new Error('Failed to compress image'));
          }
        },
        opts.outputType,
        opts.quality
      );
    };

    img.onerror = () => {
      reject(new Error('Failed to load image'));
    };

    // Load image from file
    const reader = new FileReader();
    reader.onload = (e) => {
      img.src = e.target?.result as string;
    };
    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Get level color based on user level
 * Returns a vibrant gradient color for the ring
 */
export function getLevelColor(level: number): string {
  if (level >= 50) return 'from-yellow-400 via-amber-500 to-orange-500'; // Legendary Gold
  if (level >= 40) return 'from-purple-400 via-violet-500 to-fuchsia-500'; // Epic Purple
  if (level >= 30) return 'from-cyan-400 via-blue-500 to-indigo-500'; // Rare Blue
  if (level >= 20) return 'from-emerald-400 via-green-500 to-teal-500'; // Uncommon Green
  if (level >= 10) return 'from-slate-400 via-zinc-500 to-neutral-500'; // Common Silver
  return 'from-stone-400 via-stone-500 to-stone-600'; // Starter Bronze
}

/**
 * Get level ring glow effect
 */
export function getLevelGlow(level: number): string {
  if (level >= 50) return 'shadow-amber-500/50';
  if (level >= 40) return 'shadow-violet-500/50';
  if (level >= 30) return 'shadow-blue-500/50';
  if (level >= 20) return 'shadow-green-500/50';
  if (level >= 10) return 'shadow-zinc-500/40';
  return 'shadow-stone-500/30';
}

/**
 * Get level tier name
 */
export function getLevelTier(level: number): string {
  if (level >= 50) return 'Legendary';
  if (level >= 40) return 'Epic';
  if (level >= 30) return 'Rare';
  if (level >= 20) return 'Uncommon';
  if (level >= 10) return 'Common';
  return 'Starter';
}
