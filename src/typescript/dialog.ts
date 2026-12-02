import { loadNative } from "./native.ts";

export interface DialogFilter {
  name: string;
  extensions: readonly string[];
}

export interface FileDialogOptions {
  title?: string;
  directory?: string;
  filters?: readonly DialogFilter[];
}

export interface DirectoryDialogOptions {
  title?: string;
  directory?: string;
}

export interface SaveDialogOptions extends FileDialogOptions {
  defaultName?: string;
}

export interface MessageDialogOptions {
  title?: string;
  message: string;
}

async function request<T>(kind: string, title: string, options: object): Promise<T> {
  const native = loadNative();
  if (!native.openDialog) throw new Error("Native Dialog is unavailable; rebuild Besk.");
  const response = await native.openDialog(JSON.stringify({ ...options, kind, title }));
  return JSON.parse(response) as T;
}

export class Dialog {
  private constructor() {}

  static OpenFile(options: FileDialogOptions = {}): Promise<string | null> {
    return request("openFile", options.title ?? "Open file", options);
  }

  static OpenFiles(options: FileDialogOptions = {}): Promise<string[] | null> {
    return request("openFiles", options.title ?? "Open files", options);
  }

  static OpenDirectory(options: DirectoryDialogOptions = {}): Promise<string | null> {
    return request("openDirectory", options.title ?? "Open directory", options);
  }

  static SaveFile(options: SaveDialogOptions = {}): Promise<string | null> {
    return request("saveFile", options.title ?? "Save file", options);
  }

  static async Message(options: MessageDialogOptions): Promise<void> {
    await request<null>("message", options.title ?? "Message", options);
  }

  static Confirm(options: MessageDialogOptions): Promise<boolean> {
    return request("confirm", options.title ?? "Confirm", options);
  }
}
