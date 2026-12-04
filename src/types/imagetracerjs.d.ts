declare module "imagetracerjs" {
  export interface ImageTracerOptions {
    corsenabled?: boolean;
    ltres?: number;
    qtres?: number;
    pathomit?: number;
    rightangleenhance?: boolean;
    colorsampling?: number;
    numberofcolors?: number;
    mincolorratio?: number;
    colorquantcycles?: number;
    layering?: number;
    layercontainerid?: string;
    pal?: { r: number; g: number; b: number; a: number }[];
    stroke?: string;
    strokewidth?: number;
    linefilter?: boolean;
    scale?: number;
    roundcoords?: number;
    viewbox?: boolean;
    desc?: boolean;
    lcpr?: number;
    qcpr?: number;
    blurradius?: number;
    blurdelta?: number;
  }

  export interface TracedLayer {
    color: { r: number; g: number; b: number; a: number };
    paths: Array<{
      boundingbox: [number, number, number, number];
      type: string;
      segments: Array<any>;
    }>;
  }

  export interface TracedData {
    width: number;
    height: number;
    layers: TracedLayer[];
    palette: { r: number; g: number; b: number; a: number }[];
  }

  const ImageTracer: {
    versionnumber: string;
    optionpresets: Record<string, ImageTracerOptions>;
    imageToSVG: (
      url: string,
      callback: (svgstr: string) => void,
      options?: string | ImageTracerOptions
    ) => void;
    imagedataToSVG: (
      imagedata: ImageData | { width: number; height: number; data: Uint8ClampedArray | number[] },
      options?: string | ImageTracerOptions
    ) => string;
    imagedataToTracedata: (
      imagedata: ImageData | { width: number; height: number; data: Uint8ClampedArray | number[] },
      options?: string | ImageTracerOptions
    ) => TracedData;
    getsvgstring: (tracedata: TracedData, options?: ImageTracerOptions) => string;
  };

  export default ImageTracer;
}
