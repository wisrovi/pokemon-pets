import * as vscode from 'vscode';

const ES_STRINGS: Record<string, string> = {
    'Raider departed': '⚔ Raider enviado a otra granja',
    'Raider returned': '⚔ Raider ha regresado',
    'Configure Team Sync first!': '¡Configura primero Team Sync (nombre del grupo)!',
    'Well-Rested night bonus active!': '🌙 ¡Bonus de descanso nocturno activo!',
    'Flow Mode active!': '⚡ ¡Modo Flow activo!',
};

/**
 * Lightweight bilingual localization helper (English / Spanish) based on vscode.env.language.
 */
export function t(key: string, fallback?: string): string {
    const lang = (vscode.env?.language ?? 'en').toLowerCase();
    if (lang.startsWith('es') && ES_STRINGS[key]) {
        return ES_STRINGS[key];
    }
    return fallback ?? key;
}
