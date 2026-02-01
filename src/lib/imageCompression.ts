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
 * Extract dominant color from an image URL
 * Returns RGB color values
 */
export async function extractDominantColor(imageUrl: string): Promise<{ r: number; g: number; b: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      if (!ctx) {
        resolve(null);
        return;
      }
      
      // Use small size for performance
      canvas.width = 50;
      canvas.height = 50;
      ctx.drawImage(img, 0, 0, 50, 50);
      
      try {
        const imageData = ctx.getImageData(0, 0, 50, 50).data;
        let r = 0, g = 0, b = 0, count = 0;
        
        // Sample every 4th pixel for performance
        for (let i = 0; i < imageData.length; i += 16) {
          r += imageData[i];
          g += imageData[i + 1];
          b += imageData[i + 2];
          count++;
        }
        
        resolve({
          r: Math.round(r / count),
          g: Math.round(g / count),
          b: Math.round(b / count),
        });
      } catch (error) {
        resolve(null);
      }
    };
    
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}

/**
 * Get level color based on user level
 * Returns a vibrant gradient color for the ring
 */
export function getLevelColor(level: number): string {
  if (level >= 91) return 'from-yellow-400 via-amber-500 to-orange-500'; // Immortal
  if (level >= 81) return 'from-violet-400 via-purple-500 to-fuchsia-500'; // Mythic
  if (level >= 71) return 'from-rose-400 via-pink-500 to-red-500'; // Legend
  if (level >= 61) return 'from-pink-400 via-rose-500 to-fuchsia-500'; // Grandmaster
  if (level >= 51) return 'from-purple-400 via-violet-500 to-indigo-500'; // Master
  if (level >= 41) return 'from-blue-400 via-sky-500 to-cyan-500'; // Diamond
  if (level >= 31) return 'from-cyan-400 via-teal-500 to-emerald-500'; // Platinum
  if (level >= 21) return 'from-amber-400 via-yellow-500 to-orange-500'; // Gold
  if (level >= 11) return 'from-slate-400 via-zinc-500 to-neutral-500'; // Silver
  return 'from-orange-400 via-amber-500 to-yellow-600'; // Bronze
}

/**
 * Get level ring glow effect
 */
export function getLevelGlow(level: number): string {
  if (level >= 91) return 'shadow-yellow-500/60';
  if (level >= 81) return 'shadow-violet-500/50';
  if (level >= 71) return 'shadow-rose-500/50';
  if (level >= 61) return 'shadow-pink-500/50';
  if (level >= 51) return 'shadow-purple-500/50';
  if (level >= 41) return 'shadow-blue-500/50';
  if (level >= 31) return 'shadow-cyan-500/50';
  if (level >= 21) return 'shadow-amber-500/50';
  if (level >= 11) return 'shadow-zinc-500/40';
  return 'shadow-orange-500/40';
}

/**
 * Get level tier name
 */
export function getLevelTier(level: number): string {
  if (level >= 91) return 'Immortal';
  if (level >= 81) return 'Mythic';
  if (level >= 71) return 'Legend';
  if (level >= 61) return 'Grandmaster';
  if (level >= 51) return 'Master';
  if (level >= 41) return 'Diamond';
  if (level >= 31) return 'Platinum';
  if (level >= 21) return 'Gold';
  if (level >= 11) return 'Silver';
  return 'Bronze';
}
