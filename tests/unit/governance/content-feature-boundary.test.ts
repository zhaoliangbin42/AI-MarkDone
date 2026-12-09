import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';

function readSource(path: string): string {
    return readFileSync(resolve(process.cwd(), path), 'utf8');
}

function runtimeImportSpecifiers(source: string): string[] {
    return Array.from(source.matchAll(/import(?!\s+type\b)[\s\S]*?from\s+['"]([^'"]+)['"];/g))
        .map((match) => match[1] ?? '');
}

describe('content feature bundle boundary', () => {
    it('keeps the Markdown HTML renderer outside the entire static startup graph', () => {
        const visited = new Set<string>();
        const visit = (path: string): void => {
            if (visited.has(path)) return;
            visited.add(path);
            const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
            for (const statement of source.statements) {
                if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
                if (ts.isImportDeclaration(statement) && statement.importClause?.isTypeOnly) continue;
                if (ts.isExportDeclaration(statement) && statement.isTypeOnly) continue;
                const clause = ts.isImportDeclaration(statement) ? statement.importClause : undefined;
                if (clause && !clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings)
                    && clause.namedBindings.elements.every(element => element.isTypeOnly)) continue;
                const specifier = statement.moduleSpecifier;
                if (!specifier || !ts.isStringLiteral(specifier)) continue;
                const base = specifier.text.startsWith('.') ? resolve(dirname(path), specifier.text)
                    : specifier.text.startsWith('@/') ? resolve('src', specifier.text.slice(2)) : null;
                if (!base) continue;
                const target = [`${base}.ts`, resolve(base, 'index.ts')].find(existsSync);
                if (target) visit(target);
            }
        };
        visit(resolve('src/runtimes/content/entry.ts'));
        visit(resolve('src/runtimes/content/formulaOnlyRuntime.ts'));
        expect(visited.has(resolve('src/services/renderer/renderMarkdown.ts'))).toBe(false);
    });

    it('keeps heavy panels and exporters out of startup runtime imports', () => {
        const startupSources = [
            readSource('src/runtimes/content/entry.ts'),
            readSource('src/runtimes/content/formulaOnlyRuntime.ts'),
        ];
        const forbiddenRuntimeImports = [
            '../../ui/content/reader/ReaderPanel',
            '../../ui/content/bookmarks/BookmarksPanel',
            '../../ui/content/export/SaveMessagesDialog',
            '../../ui/content/bookmarks/save/bookmarkSaveDialogSingleton',
            '../../services/copy/copy-turn-png',
            '../../../services/math/formulaAssetActions',
            '../../../services/math/formulaAssetRenderer',
        ];

        for (const source of startupSources) {
            const imports = runtimeImportSpecifiers(source);
            for (const forbiddenImport of forbiddenRuntimeImports) {
                expect(imports).not.toContain(forbiddenImport);
            }
        }
    });

    it('loads the feature graph only through a runtime-owned extension URL', () => {
        const source = readSource('src/runtimes/content/lazyContentFeatures.ts');

        expect(source).toContain('browser.runtime.getURL(extensionAssets.contentFeaturesEntry)');
        expect(source).toContain('import(/* @vite-ignore */ moduleUrl)');
        expect(source).not.toContain("import('./contentFeatures')");
    });

    it('keeps the feature facade small by importing each heavy feature on its own trigger', () => {
        const source = readSource('src/runtimes/content/contentFeatures.ts');
        const forbiddenRuntimeImports = [
            '../../ui/content/reader/ReaderPanel',
            '../../ui/content/bookmarks/BookmarksPanel',
            '../../ui/content/export/SaveMessagesDialog',
            '../../ui/content/bookmarks/save/bookmarkSaveDialogSingleton',
            '../../services/copy/copy-turn-png',
            '../../services/math/formulaAssetActions',
            '../../services/math/formulaAssetRenderer',
            '../../services/renderer/renderMarkdown',
        ];

        const imports = runtimeImportSpecifiers(source);
        for (const forbiddenImport of forbiddenRuntimeImports) {
            expect(imports).not.toContain(forbiddenImport);
        }
        expect(source).toContain("await import('../../ui/content/reader/ReaderPanel')");
        expect(source).toContain("await import('../../ui/content/bookmarks/BookmarksPanel')");
        expect(source).toContain("await import('../../ui/content/export/SaveMessagesDialog')");
        expect(source).toContain("await import('../../services/copy/copy-turn-png')");
        expect(source).toContain("await import('../../services/math/formulaAssetActions')");
        expect(source).toContain("await import('../../services/math/formulaAssetRenderer')");
        expect(source).toContain("await import('../../services/renderer/renderMarkdown')");
    });

});
