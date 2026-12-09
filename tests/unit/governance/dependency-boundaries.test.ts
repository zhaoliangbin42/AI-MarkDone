import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

function listTypeScriptFiles(directory: string): string[] {
    return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) return listTypeScriptFiles(path);
        return entry.isFile() && entry.name.endsWith('.ts') ? [path] : [];
    });
}

function extractModuleSpecifiers(source: string): string[] {
    const file = ts.createSourceFile('module.ts', source, ts.ScriptTarget.Latest);
    const imports: string[] = [];
    const add = (node: ts.Node | undefined) => {
        if (node && ts.isStringLiteralLike(node)) imports.push(node.text);
    };
    const visit = (node: ts.Node): void => {
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) add(node.moduleSpecifier);
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) add(node.arguments[0]);
        if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) add(node.argument.literal);
        ts.forEachChild(node, visit);
    };
    visit(file);
    return imports;
}

function resolveLocalImport(file: string, specifier: string): string | null {
    if (specifier.startsWith('@/')) return resolve('src', specifier.slice(2));
    return specifier.startsWith('.') ? resolve(dirname(file), specifier) : null;
}

function findForbiddenImports(file: string, source: string, forbiddenPaths: string[]): string[] {
    const forbidden = forbiddenPaths.map(path => resolve(path));
    return extractModuleSpecifiers(source).filter((specifier) => {
        const imported = resolveLocalImport(file, specifier)?.replace(/\.ts$/, '');
        return imported && forbidden.some(path => imported === path || imported.startsWith(path + sep));
    });
}

describe('Dependency boundaries (UI / Service / Driver)', () => {
    it('follows multiline imports, re-exports, and lazy imports to the actual layer', () => {
        const imports = findForbiddenImports('src/drivers/background/example.ts', [
            'import {',
            '    panel,',
            "} from '../../ui/panel';",
            "export type { Plan } from '@/services/plan';",
            "const lazy = () => import('@/ui/overlay');",
            "type Nested = import('../../services/contracts').Type;",
            "import { state } from '../../core/state';",
            "// import '../../ui/example';",
        ].join('\n'), ['src/ui', 'src/services']);
        expect(imports).toEqual(['../../ui/panel', '@/services/plan', '@/ui/overlay', '../../services/contracts']);
    });

    it.each([
        ['src/drivers', ['src/ui', 'src/services']],
        ['src/services', ['src/ui', 'src/drivers/shared/rpc', 'src/drivers/shared/clients']],
        ['src/runtimes/content', ['src/drivers/background', 'src/runtimes/background']],
        ['src/runtimes/reader', ['src/drivers/background', 'src/runtimes/background']],
        ['src/runtimes/background', ['src/ui']],
    ] as const)('%s respects its import directions', (root, forbidden) => {
        const violations = listTypeScriptFiles(root).flatMap((file) => findForbiddenImports(
            file,
            readFileSync(file, 'utf8'),
            [...forbidden],
        ).map(specifier => `${relative(process.cwd(), resolve(file))} -> ${specifier}`));
        expect(violations, violations.join('\n')).toEqual([]);
    });
});
