import type { SiteAdapter } from '../../drivers/content/adapters/base';
import type { ConversationMaterializationPortV1 } from '../../contracts/conversationMaterialization';
import type { ConversationDiscoveryContentPortV1 } from '../../contracts/conversationDiscovery';
import type { ConversationNavigationPortV1 } from '../../contracts/conversationNavigation';
import type { ConversationSurfacePortV1 } from '../../contracts/conversationSurface';
import {
    createConversationPageDocumentKeyV1,
    type ConversationDocumentRefV1,
} from '../../contracts/conversationContent';
import type { DiscoveryDiagnosticsSnapshotV1 } from '../../contracts/conversationDiscoveryDiagnostics';
import { ConversationContentRepository } from '../../services/content/ConversationContentRepository';
import { DiscoveryDiagnostics } from '../../services/content/DiscoveryDiagnostics';
import { ChatGPTConversationSurface } from '../../drivers/content/chatgpt/ChatGPTConversationSurface';
import { ChatGPTConversationHostMonitor } from './ChatGPTConversationHostMonitor';
import { ChatGPTConversationDiscoveryAdapter } from '../../drivers/content/chatgpt/ChatGPTConversationDiscoveryAdapter';
import { disposeChatGPTPageIndex, getChatGPTPageIndex } from '../../drivers/content/chatgpt/domConversationDiscovery';
import type { ChatGPTPageIndex } from '../../drivers/content/chatgpt/ChatGPTPageIndex';

export type ChatGPTConversationContentRuntimeOptions = Readonly<{
    /** Test seam; production uses the 400ms stable-host quiet window. */
    hostSettleDelayMs?: number;
}>;

const PAGE_LIFECYCLE_WAKE_COALESCE_MS = 50;
let pageEpochSequence = 0;

/**
 * ChatGPT composition root. The published content/materialization ports are
 * backed by one DOM-authoritative Repository and one shared DOM
 * materialization adapter. The Runtime also owns the bounded 5.3 bridge-memory
 * source seed; no consumer may introduce another content observer, repository,
 * or extraction path.
 *
 * The `source` and `materialization` fields are read-only projections. The
 * runtime never issues a conversation request; the document-start bridge only
 * observes the website-owned GET seed.
 */
export class ChatGPTConversationContentRuntime {
    readonly source: ConversationDiscoveryContentPortV1;
    readonly surface: ConversationSurfacePortV1;
    readonly materialization: ConversationMaterializationPortV1;
    private readonly conversationSurface: ChatGPTConversationSurface;
    private readonly graphAdapter: ChatGPTConversationDiscoveryAdapter;
    private readonly repository: ConversationContentRepository;
    private readonly hostMonitor: ChatGPTConversationHostMonitor;
    private readonly pageIndex: ChatGPTPageIndex;
    private readonly pageDocument: ConversationDocumentRefV1;
    private readonly diagnostics = new DiscoveryDiagnostics();
    private unsubscribePage: (() => void) | null = null;
    private unsubscribeGraph: (() => void) | null = null;
    private lastDocumentKey: string | null | undefined;
    private hasEnteredCanonicalDocument = false;
    private initialized = false;
    private disposed = false;
    private wakeReconcileTimer: ReturnType<typeof window.setTimeout> | null = null;
    private originalPushState: History['pushState'] | null = null;
    private originalReplaceState: History['replaceState'] | null = null;
    private wrappedPushState: History['pushState'] | null = null;
    private wrappedReplaceState: History['replaceState'] | null = null;
    private readonly handlePageShow = () => {
        this.scheduleWakeReconciliation();
    };
    private readonly handlePageResume = () => {
        this.scheduleWakeReconciliation();
    };
    private readonly handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') this.scheduleWakeReconciliation();
    };
    private readonly handlePopState = () => {
        this.synchronizeCurrentEpoch(true);
    };
    private readonly handleHashChange = () => {
        this.synchronizeCurrentEpoch(false);
    };

    constructor(
        private readonly adapter: SiteAdapter,
        options: ChatGPTConversationContentRuntimeOptions = {},
    ) {
        const pageEpochId = `runtime-${Date.now().toString(36)}-${++pageEpochSequence}`;
        this.pageDocument = Object.freeze({
            key: createConversationPageDocumentKeyV1('chatgpt', pageEpochId),
            platformId: 'chatgpt',
            identityKind: 'page' as const,
            conversationId: null,
            canonicalUrl: window.location.href,
        });
        this.graphAdapter = new ChatGPTConversationDiscoveryAdapter();
        this.repository = new ConversationContentRepository({
            resolveDocument: () => this.initialized ? this.resolveCurrentDocument() : null,
            readBaseline: (_document, signal) => this.graphAdapter.readBaseline(signal),
        });
        this.pageIndex = getChatGPTPageIndex(adapter);
        this.pageIndex.setObservationEnabled(false);
        this.hostMonitor = new ChatGPTConversationHostMonitor({
            adapter,
            index: this.pageIndex,
            repository: this.repository,
            resolveDocument: () => this.resolveCurrentDocument(),
            settleDelayMs: options.hostSettleDelayMs,
        });
        this.conversationSurface = new ChatGPTConversationSurface({
            adapter,
            content: this.repository,
            pageIndex: this.pageIndex,
        });
        const source: ConversationDiscoveryContentPortV1 = {
            read: () => this.repository.read(),
            subscribe: (listener) => this.repository.subscribe(listener),
            refresh: () => this.refreshObservedContent(),
            isCurrent: (contentToken) => this.repository.isCurrent(contentToken),
            readTurn: (target) => this.repository.readTurn(target),
        };
        this.source = Object.freeze(source);
        this.surface = this.conversationSurface;
        this.materialization = this.conversationSurface.materialization;
    }

    setNavigationPort(navigation: ConversationNavigationPortV1 | null): void {
        this.conversationSurface.setNavigationPort(navigation);
    }

    init(): void {
        if (this.initialized || this.disposed) return;
        this.initialized = true;
        this.pageIndex.setObservationEnabled(true);
        // Subscribe route ownership before the Host Monitor so a PageIndex
        // batch fences the old epoch before the same batch dirties new turns.
        this.unsubscribePage = this.pageIndex.subscribeObservations((batch) => {
            this.synchronizeCurrentEpoch(false, batch.pageUrl);
        });
        this.hostMonitor.init();
        this.unsubscribeGraph = this.graphAdapter.subscribeSignals(() => {
            this.synchronizeCurrentEpoch(false);
            this.repository.notifyBaselineCaptured();
        });
        window.addEventListener('pageshow', this.handlePageShow);
        document.addEventListener('resume', this.handlePageResume);
        document.addEventListener('visibilitychange', this.handleVisibilityChange);
        window.addEventListener('popstate', this.handlePopState);
        window.addEventListener('hashchange', this.handleHashChange);
        this.installHistoryHooks();
        this.synchronizeCurrentEpoch(true);
    }

    suspend(): void {
        if (!this.initialized) return;
        this.initialized = false;
        if (this.wakeReconcileTimer !== null) {
            window.clearTimeout(this.wakeReconcileTimer);
            this.wakeReconcileTimer = null;
        }
        window.removeEventListener('pageshow', this.handlePageShow);
        document.removeEventListener('resume', this.handlePageResume);
        document.removeEventListener('visibilitychange', this.handleVisibilityChange);
        window.removeEventListener('popstate', this.handlePopState);
        window.removeEventListener('hashchange', this.handleHashChange);
        this.restoreHistoryHooks();
        this.unsubscribePage?.();
        this.unsubscribePage = null;
        this.unsubscribeGraph?.();
        this.unsubscribeGraph = null;
        this.hostMonitor.suspend();
        this.pageIndex.setObservationEnabled(false);
        this.repository.bindCurrentDocument();
        this.lastDocumentKey = undefined;
    }

    dispose(): void {
        if (this.disposed) return;
        this.suspend();
        this.disposed = true;
        this.conversationSurface.dispose();
        this.hostMonitor.dispose();
        disposeChatGPTPageIndex(this.adapter);
        this.repository.dispose();
        this.graphAdapter.dispose();
    }

    private scheduleWakeReconciliation(): void {
        if (!this.initialized || this.wakeReconcileTimer !== null) return;
        this.wakeReconcileTimer = window.setTimeout(() => {
            this.wakeReconcileTimer = null;
            if (!this.initialized) return;

            this.hostMonitor.notifyPageShow();
            this.repository.notifyBaselineCaptured();
            this.synchronizeCurrentEpoch(true);
            this.surface.refreshSurface();
        }, PAGE_LIFECYCLE_WAKE_COALESCE_MS);
    }

    private synchronizeCurrentEpoch(force: boolean, pageUrl = window.location.href): void {
        const nextDocument = this.resolveCurrentDocument(pageUrl);
        const nextDocumentKey = nextDocument.key;
        const changed = nextDocumentKey !== this.lastDocumentKey;
        const isInitialSynchronization = this.lastDocumentKey === undefined;
        const promotesPageIdentity = this.lastDocumentKey === this.pageDocument.key
            && !this.hasEnteredCanonicalDocument
            && nextDocument.identityKind !== 'page'
            && nextDocument.conversationId !== null;
        if (nextDocument.identityKind !== 'page') this.hasEnteredCanonicalDocument = true;
        // The initial page epoch cannot own a previous canonical conversation.
        // Later home routes can retain old DOM, so their route change alone
        // cannot authorize recapture; fresh host observations still can.
        if (promotesPageIdentity) this.pageIndex.notifyPageIdentityPromotion(pageUrl);
        if (changed) this.hostMonitor.notifyRouteChanged(isInitialSynchronization || promotesPageIdentity);
        this.lastDocumentKey = nextDocumentKey;
        if (changed || force) void this.repository.enterCurrentEpoch();
    }

    private resolveCurrentDocument(pageUrl = window.location.href): ConversationDocumentRefV1 {
        const document = this.graphAdapter.resolveDocument(pageUrl);
        if (document) return document;
        return Object.freeze({
            ...this.pageDocument,
            canonicalUrl: pageUrl,
        });
    }

    private async refreshObservedContent() {
        if (!this.initialized) return this.repository.read();
        await this.repository.refresh();
        await this.hostMonitor.flushObserved();
        return this.repository.read();
    }

    /**
     * Assemble the read-only discovery diagnostics snapshot. Producers push
     * facts; this is a pure read and never changes discovery behavior.
     */
    readDiscoveryDiagnostics(): DiscoveryDiagnosticsSnapshotV1 {
        this.diagnostics.setRepositoryFacts(this.repository.readDiagnosticsFacts());
        this.diagnostics.setHostMonitorFacts(this.hostMonitor.readDiagnosticsFacts());
        return this.diagnostics.snapshot();
    }

    private installHistoryHooks(): void {
        if (this.originalPushState || this.originalReplaceState) return;
        const runtime = this;
        const originalPushState = window.history.pushState;
        const originalReplaceState = window.history.replaceState;
        this.originalPushState = originalPushState;
        this.originalReplaceState = originalReplaceState;
        this.wrappedPushState = function pushState(
            this: History,
            data: unknown,
            unused: string,
            url?: string | URL | null,
        ): void {
            originalPushState.call(this, data, unused, url);
            if (runtime.wrappedPushState === pushState) runtime.synchronizeCurrentEpoch(false);
        };
        this.wrappedReplaceState = function replaceState(
            this: History,
            data: unknown,
            unused: string,
            url?: string | URL | null,
        ): void {
            originalReplaceState.call(this, data, unused, url);
            if (runtime.wrappedReplaceState === replaceState) runtime.synchronizeCurrentEpoch(false);
        };
        window.history.pushState = this.wrappedPushState;
        window.history.replaceState = this.wrappedReplaceState;
    }

    private restoreHistoryHooks(): void {
        if (this.wrappedPushState && window.history.pushState === this.wrappedPushState && this.originalPushState) {
            window.history.pushState = this.originalPushState;
        }
        if (
            this.wrappedReplaceState
            && window.history.replaceState === this.wrappedReplaceState
            && this.originalReplaceState
        ) {
            window.history.replaceState = this.originalReplaceState;
        }
        this.originalPushState = null;
        this.originalReplaceState = null;
        this.wrappedPushState = null;
        this.wrappedReplaceState = null;
    }
}
