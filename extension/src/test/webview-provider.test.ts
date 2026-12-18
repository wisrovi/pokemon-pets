import { describe, expect, it, vi } from 'vitest';

const disposables = vi.hoisted(() => ({
    bottomDisposed: 0,
}));

vi.mock('vscode', () => ({
    Uri: {
        joinPath: (base: { fsPath: string }, ...parts: string[]) => ({
            fsPath: [base.fsPath, ...parts].join('/'),
            toString: () => `vscode-webview://test/${[base.fsPath, ...parts].join('/')}`,
        }),
    },
    workspace: {
        fs: {
            readFile: async () => new TextEncoder().encode('<body media="{media}"></body>'),
        },
    },
    ViewColumn: { One: 1 },
    window: {
        createOutputChannel: () => ({ appendLine: () => {}, dispose: () => {} }),
    },
}));

import { WebViewProvider } from '../webview-provider';

describe('WebViewProvider', () => {
    /**
     * Validates that getCachedSpriteUri rejects empty/sanitized-to-empty keys
     * while returning a webview URI for valid sprite keys.
     */
    it('returns undefined for empty or invalid sprite keys in getCachedSpriteUri', async () => {
        const ctx = {
            extensionUri: { fsPath: '/ext' },
            globalStorageUri: { fsPath: '/storage' },
        } as any;
        const provider = new WebViewProvider(ctx);

        const view = {
            viewType: WebViewProvider.viewType,
            visible: true,
            webview: {
                options: {},
                html: '',
                cspSource: 'https://csp.test',
                asWebviewUri: (uri: { fsPath: string }) => ({ toString: () => `wv://${uri.fsPath}` }),
                onDidReceiveMessage: () => ({ dispose: () => {} }),
            },
            onDidChangeVisibility: () => ({ dispose: () => {} }),
            onDidDispose: () => ({ dispose: () => {} }),
        } as any;

        await provider.resolveWebviewView(view, {} as any, {} as any);

        expect(provider.getCachedSpriteUri('...')).toBeUndefined();
        expect(provider.getCachedSpriteUri('')).toBeUndefined();
        expect(provider.getCachedSpriteUri('rayquaza')).toBe('wv:///storage/sprites/rayquaza.png');
    });

    /**
     * Validates that bottomView (panelViewType) listeners are tracked and disposed
     * when WebViewProvider.dispose() is called.
     */
    it('disposes bottomView listeners when provider is disposed', async () => {
        disposables.bottomDisposed = 0;
        const ctx = {
            extensionUri: { fsPath: '/ext' },
            globalStorageUri: { fsPath: '/storage' },
        } as any;
        const provider = new WebViewProvider(ctx);

        const bottomView = {
            viewType: WebViewProvider.panelViewType,
            visible: true,
            webview: {
                options: {},
                html: '',
                cspSource: 'https://csp.test',
                asWebviewUri: (uri: { fsPath: string }) => ({ toString: () => `wv://${uri.fsPath}` }),
                onDidReceiveMessage: () => ({ dispose: () => { disposables.bottomDisposed++; } }),
            },
            onDidChangeVisibility: () => ({ dispose: () => { disposables.bottomDisposed++; } }),
            onDidDispose: () => ({ dispose: () => { disposables.bottomDisposed++; } }),
        } as any;

        await provider.resolveWebviewView(bottomView, {} as any, {} as any);
        provider.dispose();
        expect(disposables.bottomDisposed).toBe(3);
    });
});
