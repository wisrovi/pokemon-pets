import * as vscode from 'vscode';
import { log } from './log';

export type MessageHandler = (message: unknown) => void;
export type VisibilityHandler = () => void;

const ARENA_ALLOWED_MESSAGES = new Set([
    'init',
    'scale',
    'view_mode',
    'arena_battle_start',
    'arena_idle_leader',
    'show_message',
]);

export class WebViewProvider implements vscode.WebviewViewProvider, vscode.Disposable {

    public static readonly viewType = 'pokemon-pets';
    public static readonly panelViewType = 'pokemon-pets-panel';

    private view?: vscode.WebviewView;
    private bottomView?: vscode.WebviewView;
    private bottomReady = false;
    private pendingArenaMessage: unknown = undefined;
    private panel?: vscode.WebviewPanel;
    private messageHandler?: MessageHandler;
    private visibilityHandler?: VisibilityHandler;

    /** Listeners tied to the currently resolved view; disposed on re-resolve. */
    private viewDisposables: vscode.Disposable[] = [];
    private panelDisposables: vscode.Disposable[] = [];

    constructor(private readonly context: vscode.ExtensionContext) {}

    /** Registers a callback invoked for every webview message. */
    public setMessageHandler(handler: MessageHandler): void {
        this.messageHandler = handler;
    }

    /** Registers a callback invoked when the view becomes visible. */
    public setVisibilityHandler(handler: VisibilityHandler): void {
        this.visibilityHandler = handler;
    }

    /** Returns true when either the sidebar view or fullscreen editor tab is visible. */
    public isWebviewVisible(): boolean {
        return Boolean(this.view?.visible || this.bottomView?.visible || this.panel?.visible);
    }

    /** Sends a message to the active webview(s). */
    public postMessage(message: unknown): void {
        this.view?.webview.postMessage(message);
        this.panel?.webview.postMessage(message);
        const msgType = message && typeof message === 'object' ? (message as { type?: string }).type : '';
        if (this.bottomView && msgType && ARENA_ALLOWED_MESSAGES.has(msgType)) {
            this.bottomView.webview.postMessage(message);
        }
    }

    /** Sends a message specifically to the bottom Terminal Arena webview. */
    public postToArena(message: unknown): void {
        const msgType = message && typeof message === 'object' ? (message as { type?: string }).type : '';
        if (msgType === 'arena_battle_start') {
            this.pendingArenaMessage = message;
        }
        if (this.bottomView && this.bottomReady) {
            this.bottomView.webview.postMessage(message);
        }
    }

    /** Focuses the bottom Terminal Arena panel so battles appear above the terminal bar. */
    public async revealArenaPanel(): Promise<void> {
        try {
            await vscode.commands.executeCommand('pokemon-pets-panel.focus');
        } catch {
            // Safe no-op if the panel view is not yet registered in tests
        }
    }

    /** Opens or reveals a fullscreen editor-tab webview panel for the garden. */
    public async openFullscreenTab(): Promise<void> {
        if (this.panel) {
            this.panel.reveal(vscode.ViewColumn.One);
            return;
        }
        const panel = vscode.window.createWebviewPanel(
            'pokemonPetsPanel',
            'Pokemon Pets Garden',
            vscode.ViewColumn.One,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'media')],
            },
        );
        this.panel = panel;
        panel.webview.html = await this.getHtmlContent(panel.webview);
        this.panelDisposables.push(
            panel.webview.onDidReceiveMessage(message => {
                this.messageHandler?.(message);
            }),
            panel.onDidDispose(() => {
                if (this.panel === panel) {
                    this.panel = undefined;
                    for (const d of this.panelDisposables) { d.dispose(); }
                    this.panelDisposables = [];
                }
            }),
        );
    }

    public dispose(): void {
        this.disposeViewListeners();
        for (const d of this.panelDisposables) { d.dispose(); }
        this.panelDisposables = [];
        this.panel?.dispose();
        this.panel = undefined;
    }

    private disposeViewListeners(): void {
        for (const disposable of this.viewDisposables) { disposable.dispose(); }
        this.viewDisposables = [];
    }

    public async resolveWebviewView(
        webviewView: vscode.WebviewView,
        _context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken,
    ): Promise<void> {
        if (webviewView.viewType === WebViewProvider.panelViewType) {
            this.bottomView = webviewView;
            this.bottomReady = false;
            webviewView.webview.options = {
                enableScripts: true,
                localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'media')],
            };
            webviewView.webview.html = await this.getHtmlContent(webviewView.webview, true);
            const d1 = webviewView.webview.onDidReceiveMessage(message => {
                const mType = message && typeof message === 'object' ? (message as { type?: string }).type : '';
                if (mType === 'ready' || mType === 'init') {
                    this.bottomReady = true;
                    webviewView.webview.postMessage({ type: 'view_mode', mode: 'terminal_arena' });
                    if (this.pendingArenaMessage) {
                        webviewView.webview.postMessage(this.pendingArenaMessage);
                        this.pendingArenaMessage = undefined;
                    }
                    return;
                }
                this.messageHandler?.(message);
            });
            const d2 = webviewView.onDidChangeVisibility(() => {
                if (webviewView.visible) { this.visibilityHandler?.(); }
            });
            const d3 = webviewView.onDidDispose(() => {
                if (this.bottomView === webviewView) {
                    this.bottomView = undefined;
                    this.bottomReady = false;
                }
                d1.dispose();
                d2.dispose();
                d3.dispose();
            });
            return;
        }
        // The view can be re-created (collapse/expand, moving between
        // containers) - drop listeners bound to the previous instance first.
        this.disposeViewListeners();
        this.view = webviewView;

        const webview = webviewView.webview;
        webview.options = {
            enableScripts: true,
            localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'media')],
        };
        webview.html = await this.getHtmlContent(webview);

        this.viewDisposables.push(
            webview.onDidReceiveMessage(message => {
                this.messageHandler?.(message);
            }),
            webviewView.onDidChangeVisibility(() => {
                if (webviewView.visible) {
                    this.visibilityHandler?.();
                }
            }),
            webviewView.onDidDispose(() => {
                if (this.view === webviewView) {
                    this.view = undefined;
                    this.disposeViewListeners();
                }
            }),
        );
    }

    private async getHtmlContent(webview: vscode.Webview, isArena = false): Promise<string> {
        try {
            const htmlPath = vscode.Uri.joinPath(this.context.extensionUri, 'media', 'main.html');
            const fileData = await vscode.workspace.fs.readFile(htmlPath);
            let htmlContent = new TextDecoder().decode(fileData);
            if (isArena) {
                htmlContent = htmlContent.replace('<body media=', '<body data-mode="terminal_arena" class="terminal-arena" media=');
            }

            return htmlContent
                .replaceAll('{media}', `${webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media'))}/`)
                .replaceAll('{cspSource}', webview.cspSource);
        } catch (error) {
            log('Failed to load webview HTML:', error);
            return '<html><body><p>Failed to load extension UI.</p></body></html>';
        }
    }
}
