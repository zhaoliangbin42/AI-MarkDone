import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import { extensionAssets } from './assets';

const chunkDirectory = 'content-feature-chunks';

function javascriptTree(root: string, prefix: string): string[] {
    return readdirSync(resolve(root, prefix), { withFileTypes: true }).flatMap(entry => {
        const path = `${prefix}/${entry.name}`;
        if (entry.isDirectory()) return javascriptTree(root, path);
        return entry.name.endsWith('.js') ? [path] : [];
    }).sort();
}

function moduleEdges(file: string): { statically: string[]; dynamically: string[] } {
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.ESNext);
    const statically = source.statements.flatMap((statement) => {
        if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) return [];
        const specifier = statement.moduleSpecifier;
        return specifier && ts.isStringLiteral(specifier) ? [specifier.text] : [];
    });
    const dynamically: string[] = [];
    const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
            const specifier = node.arguments[0];
            if (specifier && ts.isStringLiteralLike(specifier)) dynamically.push(specifier.text);
        }
        ts.forEachChild(node, visit);
    };
    visit(source);
    return { statically, dynamically };
}

/** Classify all shipped content JavaScript by whether a static import loads it at startup. */
export function measureContentGraphFiles(distDir: string): { startup: string[]; features: string[] } {
    const chunks = javascriptTree(distDir, chunkDirectory);
    if (!chunks.length) throw new Error(`Missing lazy content chunks in ${distDir}`);
    const entrypoints = [extensionAssets.contentRuntimeEntry, extensionAssets.contentFeaturesEntry, 'reader.js'];
    const modules = new Set([...entrypoints, ...chunks]);
    const edges = new Map<string, string[]>();
    for (const path of modules) {
        const file = resolve(distDir, path);
        if (!existsSync(file)) throw new Error(`Missing content module ${path} in ${distDir}`);
        const specifiers = moduleEdges(file);
        const resolveModule = (specifier: string) => {
            const dependency = relative(distDir, resolve(dirname(file), specifier)).split(sep).join('/');
            if ((!specifier.startsWith('./') && !specifier.startsWith('../')) || !modules.has(dependency)) {
                throw new Error(`Unexpected content module import in ${path}: ${specifier}`);
            }
            return dependency;
        };
        specifiers.dynamically.forEach(resolveModule);
        edges.set(path, specifiers.statically.map(resolveModule));
    }

    const startup = new Set<string>([extensionAssets.contentEntry]);
    const visit = (path: string) => {
        if (startup.has(path)) return;
        startup.add(path);
        for (const dependency of edges.get(path) ?? []) visit(dependency);
    };
    visit(extensionAssets.contentRuntimeEntry);
    if (startup.has(extensionAssets.contentFeaturesEntry) || startup.has('reader.js')) {
        throw new Error(`A lazy content entry is loaded at startup in ${distDir}`);
    }
    return { startup: [...startup], features: [...modules].filter(path => !startup.has(path)) };
}
