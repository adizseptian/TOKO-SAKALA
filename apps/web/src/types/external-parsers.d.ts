export interface MammothInput {
  arrayBuffer?: ArrayBuffer;
  buffer?: Buffer;
  path?: string;
}

export interface MammothResult {
  value: string;
  messages: Array<{ type: string; message: string }>;
}

export interface MammothModule {
  extractRawText?: (input: MammothInput) => Promise<MammothResult>;
  convertToHtml?: (input: MammothInput) => Promise<MammothResult>;
  default?: {
    extractRawText?: (input: MammothInput) => Promise<MammothResult>;
    convertToHtml?: (input: MammothInput) => Promise<MammothResult>;
  };
}

export interface TesseractWorker {
  recognize(image: Blob): Promise<{ data?: { text?: string } }>;
  terminate(): Promise<unknown>;
}

export interface TesseractModule {
  createWorker?: (langs?: string) => Promise<TesseractWorker>;
  default?: {
    createWorker?: (langs?: string) => Promise<TesseractWorker>;
  };
}

export interface PdfTextItem {
  str?: string;
  transform?: number[];
}

export interface PdfPageProxy {
  getTextContent(): Promise<{ items: PdfTextItem[] }>;
}

export interface PdfDocumentProxy {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfPageProxy>;
}

export interface PdfJsModule {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(params: { data: Uint8Array; useWorkerFetch?: boolean }): {
    promise: Promise<PdfDocumentProxy>;
  };
}

export interface JsPdfTextOptions {
  align?: 'left' | 'center' | 'right' | 'justify';
  maxWidth?: number;
}

export interface JsPdfConstructorOptions {
  orientation?: 'portrait' | 'landscape' | 'p' | 'l';
  unit?: 'pt' | 'px' | 'in' | 'mm' | 'cm' | 'ex' | 'em' | 'pc';
  format?: string | number[];
}

export interface JsPdfLike {
  internal: {
    pageSize: {
      getWidth(): number;
      getHeight(): number;
    };
  };
  lastAutoTable?: { finalY?: number };
  getNumberOfPages(): number;
  addPage(): JsPdfLike;
  setPage(pageNumber: number): JsPdfLike;
  setDrawColor(r: number, g?: number, b?: number): JsPdfLike;
  setFillColor(r: number, g?: number, b?: number): JsPdfLike;
  setTextColor(r: number, g?: number, b?: number): JsPdfLike;
  setFont(fontName: string, fontStyle?: string): JsPdfLike;
  setFontSize(size: number): JsPdfLike;
  line(x1: number, y1: number, x2: number, y2: number): JsPdfLike;
  roundedRect(
    x: number,
    y: number,
    w: number,
    h: number,
    rx: number,
    ry: number,
    style?: string,
  ): JsPdfLike;
  addImage?(
    imageData: string,
    format: string,
    x: number,
    y: number,
    w: number,
    h: number,
  ): JsPdfLike;
  text(text: string | string[], x: number, y: number, options?: JsPdfTextOptions): JsPdfLike;
  output(type: 'arraybuffer'): ArrayBuffer;
}

export type JsPdfConstructor = new (options?: JsPdfConstructorOptions) => JsPdfLike;

export interface AutoTableCellHookData {
  section: 'head' | 'body' | 'foot';
  row: { index: number };
  column: { index: number };
  cell: {
    styles: {
      fillColor?: [number, number, number] | number | string | false;
      textColor?: [number, number, number] | number | string | false;
      fontStyle?: string;
      fontSize?: number;
    };
  };
}

export type AutoTableOptions = Record<string, unknown>;
export type AutoTableFn = (doc: JsPdfLike, options: AutoTableOptions) => void;

export interface ExcelCellFormulaValue {
  formula: string;
  result?: number | string | boolean | Date | null;
}

export interface ExcelCellLike {
  value: unknown;
  text: string;
  numFmt?: string;
  font?: Record<string, unknown>;
  fill?: Record<string, unknown>;
  border?: Record<string, unknown>;
  alignment?: Record<string, unknown>;
}

export interface ExcelRowLike {
  height: number;
  values: unknown[] | Record<string, unknown>;
  getCell(indexOrKey: number | string): ExcelCellLike;
  eachCell(callback: (cell: ExcelCellLike, colNumber: number) => void): void;
  eachCell(
    options: { includeEmpty?: boolean },
    callback: (cell: ExcelCellLike, colNumber: number) => void,
  ): void;
}

export interface ExcelColumnLike {
  letter: string;
  width?: number;
  header?: string;
  key?: string;
  numFmt?: string;
  alignment?: Record<string, unknown>;
}

export interface ExcelWorksheetLike {
  name: string;
  workbook: ExcelWorkbookLike;
  columns?: Array<Record<string, unknown>>;
  views?: Array<Record<string, unknown>>;
  autoFilter?: string | Record<string, unknown>;
  pageSetup?: Record<string, unknown>;
  addRow(values: unknown[] | Record<string, unknown>): ExcelRowLike;
  getRow(rowNumber: number): ExcelRowLike;
  getColumn(colIndexOrKey: number | string): ExcelColumnLike;
  mergeCells(range: string): void;
  addImage?(imageId: number, range: Record<string, unknown>): void;
  eachRow(
    options: { includeEmpty?: boolean },
    callback: (row: ExcelRowLike, rowNumber: number) => void,
  ): void;
}

export interface ExcelWorkbookLike {
  creator?: string;
  created?: Date;
  modified?: Date;
  worksheets: ExcelWorksheetLike[];
  addWorksheet(name: string, options?: Record<string, unknown>): ExcelWorksheetLike;
  addImage?(img: { base64: string; extension: 'png' | 'jpeg' | 'gif' }): number;
  xlsx: {
    load(buffer: ArrayBuffer): Promise<ExcelWorkbookLike>;
    writeBuffer(): Promise<ArrayBuffer>;
  };
}

export interface ExcelJsStatic {
  Workbook: new () => ExcelWorkbookLike;
}

