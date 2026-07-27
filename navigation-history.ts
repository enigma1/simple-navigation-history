import * as vscode from 'vscode';
import { getConfig, clearConfigCache } from './config';
import type { FileEntry, GroupHistory } from './navigation-types';

let groups: Record<number, GroupHistory> = {};
let isNavigating = false;
const extId = 'simpleNavigationHistory';

const getGroupState = (group: number): GroupHistory => {
  if (!groups[group]) {
    groups[group] = {
      history: [],
      currentIndex: -1,
    };
  }

  return groups[group];
};

const isOpenInGroup = (uri: string, group: vscode.TabGroup) => {
  return group.tabs.some((tab) => {
    const input = tab.input;
    return input instanceof vscode.TabInputText && input.uri.toString() === uri;
  });
};

const cleanupGroupHistory = (group: vscode.TabGroup) => {
  const groupId = group.viewColumn;

  if (!groupId) {
    return;
  }

  const state = getGroupState(groupId);

  state.history = state.history.filter((entry) =>
    isOpenInGroup(entry.uri, group),
  );

  if (state.currentIndex >= state.history.length) {
    state.currentIndex = state.history.length - 1;
  }
};

const addToHistory = (editor: vscode.TextEditor, maxHistory: number) => {
  const group = editor.viewColumn;

  if (!group) {
    return;
  }

  const state = getGroupState(group);

  const entry: FileEntry = {
    uri: editor.document.uri.toString(),
    position: editor.selection.active,
  };

  const existingIndex = state.history.findIndex(
    (item) => item.uri === entry.uri,
  );

  if (existingIndex !== -1 && existingIndex === state.currentIndex) {
    state.history[existingIndex] = entry;
    return;
  }

  if (existingIndex !== -1) {
    state.history.splice(existingIndex, 1);

    if (existingIndex < state.currentIndex) {
      state.currentIndex--;
    }
  }

  state.history.splice(state.currentIndex + 1, 0, entry);
  state.currentIndex++;

  if (state.history.length > maxHistory) {
    state.history.shift();
    state.currentIndex--;
  }
};

const goBack = async () => {
  const editor = vscode.window.activeTextEditor;
  const group = editor?.viewColumn;

  if (!group) {
    return;
  }

  const state = getGroupState(group);

  if (state.currentIndex <= 0) {
    return;
  }

  state.currentIndex--;
  await openEntry(state.history[state.currentIndex], group);
};

const goForward = async () => {
  const editor = vscode.window.activeTextEditor;
  const group = editor?.viewColumn;

  if (!group) {
    return;
  }

  const state = getGroupState(group);

  if (state.currentIndex >= state.history.length - 1) {
    return;
  }

  state.currentIndex++;
  await openEntry(state.history[state.currentIndex], group);
};

const eraseAhead = () => {
  const editor = vscode.window.activeTextEditor;
  const group = editor?.viewColumn;

  if (!group) {
    return;
  }
  const state = getGroupState(group);
  state.history.length = state.currentIndex + 1;
};

const eraseBehind = () => {
  const editor = vscode.window.activeTextEditor;
  const group = editor?.viewColumn;

  if (!group) {
    return;
  }

  const state = getGroupState(group);

  if (state.currentIndex <= 0) {
    return;
  }

  state.history.splice(0, state.currentIndex);
  state.currentIndex = 0;
};

const openEntry = async (entry: FileEntry, group: vscode.ViewColumn) => {
  isNavigating = true;

  try {
    const uri = vscode.Uri.parse(entry.uri);
    const doc = await vscode.workspace.openTextDocument(uri);
    const editor = await vscode.window.showTextDocument(doc, {
      viewColumn: group,
      preserveFocus: false,
    });

    editor.selection = new vscode.Selection(entry.position, entry.position);
    editor.revealRange(new vscode.Range(entry.position, entry.position));
  } finally {
    isNavigating = false;
  }
};

export const activate = (context: vscode.ExtensionContext) => {
  // vscode.window.showInformationMessage('Simple Navigation History started');

  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (!editor || isNavigating) {
        return;
      }

      addToHistory(editor, getConfig().maxItems);
    }),

    vscode.window.onDidChangeTextEditorSelection((event) => {
      if (isNavigating) {
        return;
      }

      const group = event.textEditor.viewColumn;

      if (!group) {
        return;
      }

      const state = getGroupState(group);

      const current = state.history[state.currentIndex];

      if (current && current.uri === event.textEditor.document.uri.toString()) {
        current.position = event.selections[0].active;
      }
    }),

    vscode.window.tabGroups.onDidChangeTabs(() => {
      vscode.window.tabGroups.all.forEach((group) => {
        cleanupGroupHistory(group);
      });
    }),

    vscode.commands.registerCommand(`${extId}.goBack`, () => goBack()),
    vscode.commands.registerCommand(`${extId}.goForward`, () => goForward()),
    vscode.commands.registerCommand(`${extId}.eraseBehind`, () =>
      eraseBehind(),
    ),
    vscode.commands.registerCommand(`${extId}.eraseAhead`, () => eraseAhead()),
  );

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(extId)) {
        clearConfigCache();
      }
    }),
  );
};
