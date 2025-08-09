import type { ImageMetadata, ImageProcessingSettings } from "@shared/schema";

export class ImageProcessor {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor() {
    if (typeof document === 'undefined') {
      throw new Error("ImageProcessor can only be used in browser environment");
    }
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d")!;
  }

  async loadImage(file: File): Promise<{ image: HTMLImageElement; metadata: ImageMetadata }> {
    // Ensure we're in a browser environment
    if (typeof window === 'undefined' || !window.Image) {
      throw new Error("Image processing is not available in this environment");
    }

    const image = new window.Image();
    const url = URL.createObjectURL(file);
    
    return new Promise((resolve, reject) => {
      image.onload = () => {
        URL.revokeObjectURL(url);
        const metadata: ImageMetadata = {
          name: file.name,
          type: file.type,
          size: file.size,
          width: image.naturalWidth,
          height: image.naturalHeight,
        };
        resolve({ image, metadata });
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Failed to load image"));
      };
      image.src = url;
    });
  }

  processImage(
    image: HTMLImageElement,
    settings: ImageProcessingSettings,
    originalSize?: number
  ): { canvas: HTMLCanvasElement; estimatedSize: number } {
    let { width, height } = settings;
    
    // Apply crop if specified
    let sourceX = 0;
    let sourceY = 0;
    let sourceWidth = image.naturalWidth;
    let sourceHeight = image.naturalHeight;
    
    if (settings.crop) {
      sourceX = settings.crop.x;
      sourceY = settings.crop.y;
      sourceWidth = settings.crop.width;
      sourceHeight = settings.crop.height;
    }

    // Maintain aspect ratio if enabled
    if (settings.maintainAspectRatio) {
      const aspectRatio = sourceWidth / sourceHeight;
      if (width / height > aspectRatio) {
        width = height * aspectRatio;
      } else {
        height = width / aspectRatio;
      }
    }

    this.canvas.width = width;
    this.canvas.height = height;

    // Clear canvas and draw image
    this.ctx.clearRect(0, 0, width, height);
    this.ctx.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      width,
      height
    );

    // Estimate file size based on format and quality
    const estimatedSize = originalSize ? this.estimateFileSize(width, height, settings.format, settings.quality, originalSize) : 0;

    return { canvas: this.canvas, estimatedSize };
  }

  async downloadImage(canvas: HTMLCanvasElement, filename: string, format: string, quality: number): Promise<void> {
    const mimeType = this.getMimeType(format);
    let downloadCanvas = canvas;
    
    // For PNG/ICO, implement aggressive compression through multiple techniques
    if ((format === "png" || format === "ico") && quality < 100) {
      downloadCanvas = await this.compressPNG(canvas, quality);
    }
    
    // For JPEG/WebP, use native quality compression
    const qualityValue = (format === "jpeg" || format === "webp") ? quality / 100 : undefined;
    
    return new Promise((resolve, reject) => {
      downloadCanvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("Failed to create blob"));
          return;
        }
        
        // Log actual file size vs estimated for debugging
        console.log(`Downloaded ${format} file: ${this.formatFileSize(blob.size)}`);
        
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${filename}.${format}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        resolve();
      }, mimeType, qualityValue);
    });
  }

  async compressPNGPreview(canvas: HTMLCanvasElement, quality: number): Promise<HTMLCanvasElement> {
    return this.compressPNG(canvas, quality);
  }

  private async compressPNG(canvas: HTMLCanvasElement, quality: number): Promise<HTMLCanvasElement> {
    // Keep original dimensions - no resizing
    const compressedCanvas = document.createElement("canvas");
    const ctx = compressedCanvas.getContext("2d")!;
    
    compressedCanvas.width = canvas.width;
    compressedCanvas.height = canvas.height;
    
    // Only apply color reduction for compression, no dimension changes
    if (quality >= 90) {
      // High quality - just copy the original
      ctx.drawImage(canvas, 0, 0);
      return compressedCanvas;
    }
    
    // Draw original image first
    ctx.drawImage(canvas, 0, 0);
    
    // Apply subtle color reduction for very low quality only
    if (quality < 60) {
      const imageData = ctx.getImageData(0, 0, compressedCanvas.width, compressedCanvas.height);
      const data = imageData.data;
      
      // More conservative color reduction - preserve visual quality
      const levels = Math.max(16, Math.floor(quality * 0.4 + 40)); // Much more levels to preserve colors
      const step = 255 / levels;
      
      for (let i = 0; i < data.length; i += 4) {
        data[i] = Math.round(data[i] / step) * step;     // Red
        data[i + 1] = Math.round(data[i + 1] / step) * step; // Green
        data[i + 2] = Math.round(data[i + 2] / step) * step; // Blue
        // Alpha stays the same
      }
      
      ctx.putImageData(imageData, 0, 0);
    }
    
    return compressedCanvas;
  }

  private getMimeType(format: string): string {
    const mimeTypes: Record<string, string> = {
      jpeg: "image/jpeg",
      jpg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      ico: "image/x-icon",
    };
    return mimeTypes[format] || "image/jpeg";
  }

  private estimateFileSize(width: number, height: number, format: string, quality: number, originalSize: number): number {
    const pixels = width * height;
    
    // Calculate compression factor: 100% quality = original size, lower quality = smaller size
    const compressionFactor = quality / 100;
    
    let baseSize: number;
    
    switch (format) {
      case "png":
        // PNG with gentle color reduction only for quality < 60%
        // Quality 60%+ = ~90% size (minimal change), Quality 30% = ~70% size, Quality 10% = ~50% size
        baseSize = originalSize * (quality >= 60 ? 0.9 : (0.5 + (compressionFactor * 0.4)));
        break;
      case "webp":
        // WebP has excellent compression and works well
        baseSize = originalSize * (0.15 + (compressionFactor * 0.85));
        break;
      case "ico":
        // ICO with color reduction similar to PNG
        baseSize = originalSize * (0.05 + (compressionFactor * 0.8));
        break;
      default: // jpeg
        // JPEG compression works well in browsers
        baseSize = originalSize * (0.05 + (compressionFactor * 0.95));
        break;
    }
    
    return Math.round(Math.max(baseSize, 1024)); // Minimum 1KB file size
  }

  formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${Math.round(bytes / (1024 * 1024))} MB`;
  }
}
