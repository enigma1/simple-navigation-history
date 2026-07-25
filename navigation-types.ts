import * as vscode from 'vscode';

export type FileEntry = {
  uri: string;
  position: vscode.Position;
};

export type GroupHistory = {
  history: FileEntry[];
  currentIndex: number;
};
