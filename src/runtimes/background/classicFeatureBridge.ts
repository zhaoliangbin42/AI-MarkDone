// This bridge is prepended to the classic entry. Only the separately built
// extension-local feature factory may be loaded after startup.
type Factory = (...args: any[]) => void;
type RuntimeUrlOwner = { runtime?: { getURL?: (path: string) => string } };
type PackagedScriptHost = {
    registerAimdBackground?: (id: string, dependencies: string[], factory: Factory) => void;
    importScripts?: (path: string) => void;
    addEventListener?: (event: 'install', listener: (event: { waitUntil(pending: Promise<unknown>): void }) => void) => void;
    document?: Document;
    browser?: RuntimeUrlOwner;
    chrome?: RuntimeUrlOwner;
};

export function installBackgroundFeatureBridge(featureFile: string, host: PackagedScriptHost = globalThis as PackagedScriptHost): void {
    const featureId = featureFile.slice(0, -'.js'.length);
    const entryExports: Record<string, unknown> = {};
    let entryStarted = false;
    let featureFactory: Factory | undefined;
    let feature: Promise<Record<string, unknown>> | undefined;

    async function registerFeature(): Promise<Factory> {
        if (featureFactory) return featureFactory;
        if (host.importScripts) {
            host.importScripts(featureFile);
        } else {
            const document = host.document;
            const runtime = host.browser?.runtime ?? host.chrome?.runtime;
            const url = runtime?.getURL?.(featureFile);
            if (!document || !url) throw new Error('Background feature script cannot be loaded');
            await new Promise<void>((resolve, reject) => {
                const script = document.createElement('script');
                script.src = url;
                script.onload = () => { script.remove(); resolve(); };
                script.onerror = () => { script.remove(); reject(new Error('Background feature script could not load')); };
                (document.head ?? document.documentElement).appendChild(script);
            });
        }
        if (!featureFactory) throw new Error('Background feature script did not register');
        return featureFactory;
    }

    function loadFeature(
        dependencies: string[],
        resolve: (exports: Record<string, unknown>) => void,
        reject: (error: unknown) => void,
    ): void {
        if (dependencies.length !== 1 || dependencies[0] !== `./${featureId}`) {
            reject(new Error('Unexpected background feature request'));
            return;
        }
        feature ??= registerFeature().then(factory => {
            const exports = {};
            factory(exports, entryExports);
            return exports;
        }).catch((error: unknown) => {
            feature = undefined;
            throw error;
        });
        void feature.then(resolve, reject);
    }

    host.registerAimdBackground = (id, dependencies, factory) => {
        if (id === 'background' && dependencies.join(',') === 'require,exports' && !entryStarted) {
            entryStarted = true;
            factory(loadFeature, entryExports);
            return;
        }
        if (id === featureId && dependencies.join(',') === 'exports,./background' && !featureFactory) {
            featureFactory = factory;
            return;
        }
        throw new Error('Unexpected background factory registration');
    };
    // Chrome requires local importScripts resources to be registered at
    // install time. Registration stores the factory without evaluating it.
    if (host.importScripts) host.addEventListener?.('install', event => event.waitUntil(registerFeature()));
}
