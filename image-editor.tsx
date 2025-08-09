import { useState, useMemo } from "react";
import { ImageProcessor } from "@/lib/image-processor";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Upload, RotateCcw, Eye, Download, X, FileImage, Wand2, Columns } from "lucide-react";
import type { ImageMetadata, ImageProcessingSettings } from "@shared/schema";

export function ImageEditor() {
  const [originalImage, setOriginalImage] = useState<HTMLImageElement>();
  const [processedCanvas, setProcessedCanvas] = useState<HTMLCanvasElement>();
  const [metadata, setMetadata] = useState<ImageMetadata>();
  const [settings, setSettings] = useState<ImageProcessingSettings>({
    quality: 100,
    format: "jpeg",
    width: 1920,
    height: 1080,
    maintainAspectRatio: true,
    outputFilename: "processed-image",
  });
  const [estimatedSize, setEstimatedSize] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewMode, setPreviewMode] = useState<"split" | "original" | "processed">("split");

  // Initialize ImageProcessor only on client side
  const imageProcessor = useMemo(() => {
    if (typeof window !== 'undefined') {
      try {
        return new ImageProcessor();
      } catch (error) {
        console.error('Failed to initialize ImageProcessor:', error);
        return null;
      }
    }
    return null;
  }, []);

  const handleImageLoad = (image: HTMLImageElement, imageMetadata: ImageMetadata) => {
    setOriginalImage(image);
    setMetadata(imageMetadata);
    setProcessedCanvas(undefined);
    
    // Update estimated size based on current settings
    updateEstimatedSize(image, settings);
  };

  const handleSettingsChange = (newSettings: Partial<ImageProcessingSettings>) => {
    const updatedSettings = { ...settings, ...newSettings };
    setSettings(updatedSettings);
    
    if (originalImage) {
      updateEstimatedSize(originalImage, updatedSettings);
    }
  };

  const updateEstimatedSize = (image: HTMLImageElement, currentSettings: ImageProcessingSettings) => {
    if (!imageProcessor) return;
    const { estimatedSize } = imageProcessor.processImage(image, currentSettings, metadata?.size);
    setEstimatedSize(estimatedSize);
  };

  const handleProcessImage = async () => {
    if (!originalImage || !imageProcessor) return;
    
    setIsProcessing(true);
    
    try {
      const { canvas } = imageProcessor.processImage(originalImage, settings, metadata?.size);
      
      // For PNG/ICO with quality < 100%, generate the preview using the same compression that download will use
      let previewCanvas = canvas;
      if ((settings.format === "png" || settings.format === "ico") && settings.quality < 100) {
        previewCanvas = await imageProcessor.compressPNGPreview(canvas, settings.quality);
      }
      
      setProcessedCanvas(previewCanvas);
      setShowPreview(true); // Open the preview modal automatically
    } catch (error) {
      console.error("Error processing image:", error);
      alert("Error processing image. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadImage = async () => {
    if (!processedCanvas || !imageProcessor) return;
    
    try {
      await imageProcessor.downloadImage(
        processedCanvas,
        settings.outputFilename,
        settings.format,
        settings.quality
      );
    } catch (error) {
      console.error("Error downloading image:", error);
      alert("Error downloading image. Please try again.");
    }
  };

  const handleReset = () => {
    if (metadata) {
      const resetSettings: ImageProcessingSettings = {
        quality: 100,
        format: "jpeg",
        width: metadata.width,
        height: metadata.height,
        maintainAspectRatio: true,
        outputFilename: metadata.name.split('.')[0] + "-processed",
      };
      setSettings(resetSettings);
      setProcessedCanvas(undefined);
      
      if (originalImage) {
        updateEstimatedSize(originalImage, resetSettings);
      }
    }
  };

  // Helper functions
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const img = new Image();
    img.onload = () => {
      const metadata: ImageMetadata = {
        name: file.name,
        size: file.size,
        type: file.type,
        width: img.naturalWidth,
        height: img.naturalHeight,
        lastModified: file.lastModified,
      };
      
      setOriginalImage(img);
      setMetadata(metadata);
      setProcessedCanvas(undefined);
      setSettings({
        ...settings,
        width: img.naturalWidth,
        height: img.naturalHeight,
        outputFilename: file.name.split('.')[0] + "-processed",
      });
      
      if (imageProcessor) {
        const { estimatedSize } = imageProcessor.processImage(img, settings, file.size);
        setEstimatedSize(estimatedSize);
      }
    };
    
    img.src = URL.createObjectURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      const input = document.createElement('input');
      input.type = 'file';
      input.files = e.dataTransfer.files;
      handleFileUpload({ target: input } as any);
    }
  };

  const formats = [
    { key: "jpeg", label: "JPG", color: "text-blue-500", desc: "Excellent compression" },
    { key: "png", label: "PNG", color: "text-green-500", desc: "Good compression" },
    { key: "webp", label: "WebP", color: "text-purple-500", desc: "Excellent compression" },
    { key: "ico", label: "ICO", color: "text-orange-500", desc: "Good compression" },
  ] as const;

  return (
    <div className="space-y-6">
      {/* 1. Upload Area */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Upload Image</CardTitle>
        </CardHeader>
        <CardContent>
          <div
            className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-8 text-center hover:border-blue-400 dark:hover:border-blue-500 transition-colors cursor-pointer"
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => document.getElementById('file-input')?.click()}
            data-testid="drop-zone"
          >
            {originalImage && metadata ? (
              <div className="space-y-4">
                <img
                  src={originalImage.src}
                  alt="Uploaded"
                  className="max-w-full max-h-48 mx-auto object-contain rounded-lg"
                  data-testid="uploaded-image"
                />
                <Button
                  variant="outline"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOriginalImage(undefined);
                    setMetadata(undefined);
                    setProcessedCanvas(undefined);
                  }}
                  data-testid="button-reset-image"
                >
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Reset Image
                </Button>
              </div>
            ) : (
              <div>
                <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-600 dark:text-gray-300 mb-2">
                  Drop your image here, or click to upload
                </p>
                <p className="text-sm text-gray-500">
                  Supports JPG, PNG, WebP, ICO formats
                </p>
              </div>
            )}
            <input
              id="file-input"
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
              data-testid="input-file"
            />
          </div>
        </CardContent>
      </Card>

      {/* 2. Image Details */}
      {metadata && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Image Details</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Name:</span>
                <span data-testid="text-image-name">{metadata.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Type:</span>
                <span data-testid="text-image-type">{metadata.type}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Size:</span>
                <span data-testid="text-image-size">{formatFileSize(metadata.size)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600 dark:text-gray-400">Dimensions:</span>
                <span data-testid="text-image-dimensions">{metadata.width} × {metadata.height}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 3. Compression Menu */}
      {metadata && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Compression</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <Label className="block text-sm font-medium mb-3">
                  Quality: {settings.quality}%
                </Label>
                <Slider
                  value={[settings.quality]}
                  onValueChange={(value) => handleSettingsChange({ quality: value[0] })}
                  max={100}
                  min={1}
                  step={1}
                  className="w-full"
                  data-testid="slider-quality"
                />
                <div className="flex justify-between text-xs text-gray-500 mt-1">
                  <span>Smallest</span>
                  <span>Estimated: {formatFileSize(estimatedSize)}</span>
                  <span>Original</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 4. Format Conversion */}
      {metadata && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Format Conversion</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2">
              {formats.map((format) => (
                <Button
                  key={format.key}
                  variant={settings.format === format.key ? "default" : "outline"}
                  className="p-3 h-auto flex flex-col items-center space-y-1"
                  onClick={() => handleSettingsChange({ format: format.key as any })}
                  data-testid={`button-format-${format.key}`}
                >
                  <FileImage className={`w-5 h-5 ${format.color}`} />
                  <span className="text-sm font-medium">{format.label}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">{format.desc}</span>
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 5. Resize Dimensions */}
      {metadata && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Resize Dimensions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center space-x-2">
                <Switch
                  checked={settings.maintainAspectRatio}
                  onCheckedChange={(checked) => handleSettingsChange({ maintainAspectRatio: checked })}
                  data-testid="switch-aspect-ratio"
                />
                <Label className="text-sm">Maintain aspect ratio</Label>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="block text-sm font-medium mb-2">Width</Label>
                  <Input
                    type="number"
                    value={settings.width}
                    onChange={(e) => {
                      const width = parseInt(e.target.value) || 0;
                      if (settings.maintainAspectRatio && metadata) {
                        const height = Math.round((width * metadata.height) / metadata.width);
                        handleSettingsChange({ width, height });
                      } else {
                        handleSettingsChange({ width });
                      }
                    }}
                    data-testid="input-width"
                  />
                </div>
                <div>
                  <Label className="block text-sm font-medium mb-2">Height</Label>
                  <Input
                    type="number"
                    value={settings.height}
                    onChange={(e) => {
                      const height = parseInt(e.target.value) || 0;
                      if (settings.maintainAspectRatio && metadata) {
                        const width = Math.round((height * metadata.width) / metadata.height);
                        handleSettingsChange({ width, height });
                      } else {
                        handleSettingsChange({ height });
                      }
                    }}
                    data-testid="input-height"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 6. Process Button */}
      {metadata && (
        <div className="text-center">
          <Button
            onClick={handleProcessImage}
            disabled={isProcessing}
            size="lg"
            className="px-8"
            data-testid="button-process"
          >
            {isProcessing ? (
              <>
                <Wand2 className="w-5 h-5 mr-2 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <Wand2 className="w-5 h-5 mr-2" />
                Process Image
              </>
            )}
          </Button>
        </div>
      )}

      {/* 7. Preview Modal */}
      {showPreview && processedCanvas && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-6xl max-h-[90vh] overflow-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold">Image Preview</h3>
              <div className="flex items-center space-x-3">
                <Button
                  variant={previewMode === "split" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setPreviewMode("split")}
                  data-testid="button-preview-split"
                >
                  <Columns className="w-4 h-4 mr-1" />
                  Split
                </Button>
                <Button
                  variant={previewMode === "original" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setPreviewMode("original")}
                  data-testid="button-preview-original"
                >
                  Original
                </Button>
                <Button
                  variant={previewMode === "processed" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setPreviewMode("processed")}
                  data-testid="button-preview-processed"
                >
                  Processed
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowPreview(false)}
                  data-testid="button-close-preview"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="p-6">
              {/* Image Comparison */}
              <div className={`grid gap-6 mb-6 ${previewMode === "split" ? "md:grid-cols-2" : "grid-cols-1"}`}>
                {(previewMode === "split" || previewMode === "original") && originalImage && (
                  <div>
                    <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Original</h4>
                    <div className="bg-gray-100 dark:bg-gray-800 rounded-lg border p-4 flex items-center justify-center">
                      <img
                        src={originalImage.src}
                        alt="Original"
                        className="max-w-full max-h-64 object-contain rounded-lg"
                        data-testid="preview-original"
                      />
                    </div>
                    {metadata && (
                      <div className="mt-2 text-xs text-gray-500 dark:text-gray-400 space-y-1">
                        <div className="flex justify-between">
                          <span>Size:</span>
                          <span>{formatFileSize(metadata.size)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Format:</span>
                          <span>{metadata.type.split('/')[1].toUpperCase()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Dimensions:</span>
                          <span>{metadata.width} × {metadata.height}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {(previewMode === "split" || previewMode === "processed") && processedCanvas && (
                  <div>
                    <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">Processed</h4>
                    <div className="bg-gray-100 dark:bg-gray-800 rounded-lg border p-4 flex items-center justify-center">
                      <canvas
                        ref={(canvas) => {
                          if (canvas && processedCanvas) {
                            canvas.width = processedCanvas.width;
                            canvas.height = processedCanvas.height;
                            canvas.style.maxWidth = "100%";
                            canvas.style.maxHeight = "16rem";
                            canvas.style.objectFit = "contain";
                            const ctx = canvas.getContext("2d");
                            if (ctx) {
                              ctx.drawImage(processedCanvas, 0, 0);
                            }
                          }
                        }}
                        className="rounded-lg"
                        data-testid="preview-processed"
                      />
                    </div>
                    <div className="mt-2 text-xs text-gray-500 dark:text-gray-400 space-y-1">
                      <div className="flex justify-between">
                        <span>Size:</span>
                        <span className="text-emerald-600 dark:text-emerald-400">{formatFileSize(estimatedSize)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Format:</span>
                        <span>{settings.format.toUpperCase()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Dimensions:</span>
                        <span>{settings.width} × {settings.height}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Output Settings */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Output Settings</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div>
                      <Label className="block text-sm font-medium mb-2">Output Filename</Label>
                      <div className="flex items-center space-x-2">
                        <Input
                          type="text"
                          value={settings.outputFilename}
                          onChange={(e) => handleSettingsChange({ outputFilename: e.target.value })}
                          className="flex-1"
                          data-testid="input-output-filename"
                        />
                        <span className="text-sm text-gray-500 dark:text-gray-400">
                          .{settings.format}
                        </span>
                      </div>
                    </div>

                    {/* Processing Summary */}
                    <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4">
                      <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                        Processing Summary
                      </h4>
                      <div className="grid grid-cols-2 gap-4 text-xs">
                        <div className="space-y-2">
                          <div className="flex justify-between">
                            <span className="text-gray-600 dark:text-gray-400">Compression:</span>
                            <span className="text-gray-900 dark:text-white">{settings.quality}%</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600 dark:text-gray-400">Format:</span>
                            <span className="text-gray-900 dark:text-white">{settings.format.toUpperCase()}</span>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <div className="flex justify-between">
                            <span className="text-gray-600 dark:text-gray-400">Size Reduction:</span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              {metadata ? Math.round(((metadata.size - estimatedSize) / metadata.size) * 100) : 0}%
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600 dark:text-gray-400">Dimensions:</span>
                            <span className="text-gray-900 dark:text-white">
                              {metadata && settings.width === metadata.width && settings.height === metadata.height
                                ? "Unchanged"
                                : "Resized"}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Download Button */}
                    <Button
                      onClick={handleDownloadImage}
                      className="w-full"
                      size="lg"
                      data-testid="button-download"
                    >
                      <Download className="w-5 h-5 mr-2" />
                      Download Image
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
