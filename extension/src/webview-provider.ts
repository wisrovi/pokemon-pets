import * as vscode from 'vscode';
import { log } from './log';

export type MessageHandler = (message: unknown) => void;
export type VisibilityHandler = () => void;
export type BaselineStateProvider = () => {
    active: boolean;
    activeDays: number;
    targetDays: number;
    cohort: string;
} | null;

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
    private baselineProvider?: BaselineStateProvider;

    /** Listeners tied to the currently resolved view; disposed on re-resolve. */
    private viewDisposables: vscode.Disposable[] = [];
    private bottomDisposables: vscode.Disposable[] = [];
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

    /** Registers a provider to render a minimal static card when Study Baseline mode is active. */
    public setBaselineProvider(provider: BaselineStateProvider): void {
        this.baselineProvider = provider;
    }

    /** Re-renders active webviews (used when switching between Study Baseline and Normal modes). */
    public async refreshViews(): Promise<void> {
        if (this.view) {
            this.view.webview.html = await this.getHtmlContent(this.view.webview);
        }
        if (this.panel) {
            this.panel.webview.html = await this.getHtmlContent(this.panel.webview);
        }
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

    /** Sends a duel/arena message directly to the active garden webview (when native binary is inactive). */
    public postToArena(message: unknown): void {
        this.view?.webview.postMessage(message);
        this.panel?.webview.postMessage(message);
    }

    /** Resolves a lazily cached sprite PNG inside globalStorageUri/sprites for use in the active webview. */
    public getCachedSpriteUri(spriteKey: string): string | undefined {
        const wv = this.view?.webview ?? this.panel?.webview;
        if (!wv) { return undefined; }
        const safe = spriteKey.replace(/[^a-zA-Z0-9_-]/g, '');
        if (!safe) { return undefined; }
        return wv.asWebviewUri(vscode.Uri.joinPath(this.context.globalStorageUri, 'sprites', `${safe}.png`)).toString();
    }

    /** No-op: never steal focus from the user's Terminal or editor. */
    public async revealArenaPanel(): Promise<void> {
        return;
    }

    /** Opens or reveals a fullscreen editor-tab webview panel for the garden. */
    public async openFullscreenTab(): Promise<void> {
        if (this.panel) {
            this.panel.reveal(vscode.ViewColumn.One);
            return;
        }
        const panel = vscode.window.createWebviewPanel(
            'pokemonPetsPanel',
            'wPokemon',
            vscode.ViewColumn.One,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [
                    vscode.Uri.joinPath(this.context.extensionUri, 'media'),
                    vscode.Uri.joinPath(this.context.globalStorageUri, 'sprites'),
                ],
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
        this.disposeBottomListeners();
        for (const d of this.panelDisposables) { d.dispose(); }
        this.panelDisposables = [];
        this.panel?.dispose();
        this.panel = undefined;
    }

    private disposeViewListeners(): void {
        for (const disposable of this.viewDisposables) { disposable.dispose(); }
        this.viewDisposables = [];
    }

    private disposeBottomListeners(): void {
        for (const disposable of this.bottomDisposables) { disposable.dispose(); }
        this.bottomDisposables = [];
    }

    public async resolveWebviewView(
        webviewView: vscode.WebviewView,
        _context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken,
    ): Promise<void> {
        if (webviewView.viewType === WebViewProvider.panelViewType) {
            this.disposeBottomListeners();
            this.bottomView = webviewView;
            this.bottomReady = false;
            webviewView.webview.options = {
                enableScripts: true,
                localResourceRoots: [
                    vscode.Uri.joinPath(this.context.extensionUri, 'media'),
                    vscode.Uri.joinPath(this.context.globalStorageUri, 'sprites'),
                ],
            };
            webviewView.webview.html = await this.getHtmlContent(webviewView.webview, true);
            this.bottomDisposables.push(
                webviewView.webview.onDidReceiveMessage(message => {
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
                }),
                webviewView.onDidChangeVisibility(() => {
                    if (webviewView.visible) { this.visibilityHandler?.(); }
                }),
                webviewView.onDidDispose(() => {
                    if (this.bottomView === webviewView) {
                        this.bottomView = undefined;
                        this.bottomReady = false;
                        this.disposeBottomListeners();
                    }
                }),
            );
            return;
        }
        // The view can be re-created (collapse/expand, moving between
        // containers) - drop listeners bound to the previous instance first.
        this.disposeViewListeners();
        this.view = webviewView;

        const webview = webviewView.webview;
        webview.options = {
            enableScripts: true,
            localResourceRoots: [
                vscode.Uri.joinPath(this.context.extensionUri, 'media'),
                vscode.Uri.joinPath(this.context.globalStorageUri, 'sprites'),
            ],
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
        const baseline = !isArena ? this.baselineProvider?.() : null;
        if (baseline?.active) {
            const pct = Math.min(100, Math.round((baseline.activeDays / Math.max(1, baseline.targetDays)) * 100));
            return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';" />
<style>
  body { font-family: var(--vscode-font-family, sans-serif); color: var(--vscode-foreground); background: var(--vscode-sideBar-background); padding: 16px; margin: 0; }
  .card { border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.25)); border-radius: 8px; padding: 14px; background: var(--vscode-editor-background); }
  .title { font-size: 13px; font-weight: 600; margin: 0 0 8px 0; }
  .desc { font-size: 12px; opacity: 0.85; line-height: 1.45; margin: 0 0 12px 0; }
  .bar-bg { height: 6px; border-radius: 4px; background: rgba(128,128,128,0.25); overflow: hidden; margin-bottom: 6px; }
  .bar-fill { height: 100%; width: ${pct}%; background: var(--vscode-progressBar-background, #0078d4); }
  .meta { font-size: 11px; opacity: 0.75; }
</style>
</head>
<body>
  <div class="card">
    <p class="title">🔬 wPokemon Study Mode (Control Phase)</p>
    <p class="desc">Your garden, Pokémon, and progress are safely paused during the baseline phase. Passive coding metrics are recorded anonymously (no code or prompts).</p>
    <div class="bar-bg"><div class="bar-fill"></div></div>
    <p class="meta">Active days: ${baseline.activeDays} / ${baseline.targetDays} · Cohort ${baseline.cohort}</p>
    <p class="meta">Run <strong>wPokemon: Study Status / Opt-in</strong> in Command Palette to view details or opt out anytime.</p>
  </div>
</body>
</html>`;
        }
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
