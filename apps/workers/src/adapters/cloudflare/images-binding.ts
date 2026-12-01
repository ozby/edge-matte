export interface ImagesBindingResult {
  response(): Promise<Response>;
}

export interface ImagesTransformOptions {
  flip?: "h";
  segment?: "foreground";
  width?: number;
  height?: number;
  fit?: "scale-down";
}

export interface ImagesBindingTransform {
  transform(options: ImagesTransformOptions): ImagesBindingTransform;
  output(options: { format: "image/png" }): Promise<ImagesBindingResult>;
}

export interface ImagesBinding {
  input(stream: ReadableStream): ImagesBindingTransform;
}
