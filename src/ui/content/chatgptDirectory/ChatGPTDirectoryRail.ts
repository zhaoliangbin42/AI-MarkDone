import { getPreviewCreditCss, previewCreditHtml } from '../components/previewCredit';
import { subscribeLocaleChange, t } from '../components/i18n';
import type { Theme } from '../../../core/types/theme';
import {
    areAppearanceSnapshotsEqual,
    createAppearanceSnapshot,
    type AppearanceSnapshot,
} from '../../../style/appearance';
import { AppearanceScope } from '../../../style/appearanceScope';
import type { UserThemeOverrides } from '../../../style/tokens';
import { ensureStyle } from '../../../style/shadow';
import type { ChatGPTConversationRound } from '../../../drivers/content/chatgpt/types';
import type { DiscoveryHistoryStatusV1 } from '../../../contracts/conversationDiscoveryDiagnostics';
import { AIMD_CONVERSATION_SURFACE_CONSUMER_ATTRIBUTE } from '../../../contracts/conversationSurface';
import {
    CHATGPT_DIRECTORY_RIGHT_INSET_STEP_PX,
    DEFAULT_CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS,
    DEFAULT_CHATGPT_DIRECTORY_RIGHT_INSET_PX,
    DEFAULT_SETTINGS,
    MAX_CHATGPT_DIRECTORY_RIGHT_INSET_PX,
    MIN_CHATGPT_DIRECTORY_RIGHT_INSET_PX,
    type ChatGPTDirectoryMode,
    type ChatGPTDirectoryPromptLabelMode,
} from '../../../core/settings/types';
import { normalizeChatGPTDirectoryPreviewMaxChars, normalizeChatGPTDirectoryPreviewFontSizePx } from '../../../core/settings/migrations';
import { MessageToolbar, type MessageToolbarAction } from '../MessageToolbar';
import { TooltipDelegate } from '../../../utils/tooltip';
import { directoryRoundKey, groupDirectoryRounds, type DirectoryRoundGroup, type DirectoryRoundTimelineTime } from './directoryRoundGroups';
import { createGroupRow, directoryGroupCss, groupBackLabel, groupDetails, groupTitle } from './directoryGroupPresentation';

const RAIL_ID = 'aimd-chatgpt-directory-rail';
const PREVIEW_ID = 'aimd-chatgpt-directory-preview';
const GROUP_ID = 'aimd-chatgpt-directory-group';
const PREVIEW_STYLE_ID = 'aimd-chatgpt-directory-preview-style';
const PREVIEW_TOKEN_STYLE_ID = 'aimd-chatgpt-directory-preview-tokens';
const HOVER_RADIUS = 3;
const EXPANDED_LABEL_HEAD_LENGTH = 15;
const EXPANDED_LABEL_HEAD_TAIL_MAX_LENGTH = 30;
const USER_INTERACTION_IDLE_MS = 800;
const PREVIEW_CLOSE_DELAY_MS = 400;
const PREVIEW_MIN_WIDTH_PX = 360;
const PREVIEW_MAX_VIEWPORT_RATIO = 0.65;
const PREVIEW_WIDTH_BASE_CHARS = 40;
const PREVIEW_WIDTH_STEP_CHARS = 120;
const PREVIEW_WIDTH_STEP_PX = 100;
const GROUP_WIDTH_PX = 280;
const GROUP_PREVIEW_MIN_WIDTH_PX = 280;

export type ChatGPTDirectoryPreviewToolbarFactory = (round: ChatGPTConversationRound) => MessageToolbar | null;

export type ChatGPTDirectoryPreviewActionsFactory = (
    round: ChatGPTConversationRound,
) => MessageToolbarAction[];

function formatExpandedLabel(value: string, mode: ChatGPTDirectoryPromptLabelMode): string {
    const normalized = value.replace(/\s+/g, ' ').trim();
    const chars = Array.from(normalized);
    if (mode === 'headTail') {
        if (chars.length <= EXPANDED_LABEL_HEAD_TAIL_MAX_LENGTH) return normalized;
        return `${chars.slice(0, EXPANDED_LABEL_HEAD_LENGTH).join('')}…${chars.slice(-EXPANDED_LABEL_HEAD_LENGTH).join('')}`;
    }
    if (chars.length <= EXPANDED_LABEL_HEAD_LENGTH) return normalized;
    return `${chars.slice(0, EXPANDED_LABEL_HEAD_LENGTH).join('')}…`;
}

function normalizeRightInsetPx(value: unknown): number {
    const numeric = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
    if (!Number.isFinite(numeric)) return DEFAULT_CHATGPT_DIRECTORY_RIGHT_INSET_PX;
    const clamped = Math.min(MAX_CHATGPT_DIRECTORY_RIGHT_INSET_PX, Math.max(MIN_CHATGPT_DIRECTORY_RIGHT_INSET_PX, numeric));
    return Math.round(clamped / CHATGPT_DIRECTORY_RIGHT_INSET_STEP_PX) * CHATGPT_DIRECTORY_RIGHT_INSET_STEP_PX;
}

function resolveDirectoryEntryText(round: ChatGPTConversationRound): string {
    return [round.userPrompt, round.preview, round.assistantContent]
        .map((value) => value.replace(/\s+/g, ' ').trim())
        .find((value) => value.length > 0) ?? '';
}

function resolvePreviewWidth(text: string): number {
    const charCount = Array.from(text).length;
    const extraSteps = charCount <= PREVIEW_WIDTH_BASE_CHARS
        ? 0
        : Math.ceil((charCount - PREVIEW_WIDTH_BASE_CHARS) / PREVIEW_WIDTH_STEP_CHARS);
    return PREVIEW_MIN_WIDTH_PX + extraSteps * PREVIEW_WIDTH_STEP_PX;
}

function getDirectoryPortalHost(): HTMLElement | null {
    // Match the already-proven lower-right ChatGPT controls: a page-level
    // fixed host under body, with documentElement only as the early-start
    // fallback before body has been created.
    return document.body ?? document.documentElement ?? null;
}

export class ChatGPTDirectoryRail {
    private rootEl: HTMLElement;
    private shadowRoot: ShadowRoot;
    private railAppearanceScope: AppearanceScope;
    private listEl: HTMLDivElement;
    private navigationControlsEl: HTMLDivElement;
    private navigationControls: HTMLButtonElement[] = [];
    private tooltipDelegate: TooltipDelegate;
    private previewEl: HTMLDivElement;
    private previewAppearanceScope: AppearanceScope;
    private groupEl: HTMLDivElement;
    private groupListEl: HTMLUListElement;
    private groupAppearanceScope: AppearanceScope;
    private groupBack: HTMLButtonElement;
    private unsubscribeGroupLocale: () => void;
    private appearance: AppearanceSnapshot;
    private rounds: ChatGPTConversationRound[] = [];
    private roundsSignature = '';
    private itemsByPosition = new Map<number, HTMLElement>();
    private roundsByPosition = new Map<number, ChatGPTConversationRound>();
    private roundsByKey = new Map<string, ChatGPTConversationRound>();
    private liveRoundsByPosition = new Map<number, ChatGPTConversationRound>();
    private railTargetsByKey = new Map<string, HTMLElement>();
    private activeRailTarget: HTMLElement | undefined;
    private groupButtonsByKey = new Map<string, HTMLButtonElement>();
    private groupsByKey = new Map<string, DirectoryRoundGroup>();
    private times: ReadonlyMap<string, DirectoryRoundTimelineTime> = new Map();
    private renderedTimes: ReadonlyMap<string, DirectoryRoundTimelineTime> = this.times;
    private openGroup: DirectoryRoundGroup | null = null;
    private groupPreviewKey: string | null = null;
    private groupPointerInside = false;
    private groupRenderPending = false;
    private suppressOpenOnFocus = false;
    private bookmarkedPositions = new Set<number>();
    private activePosition = 0;
    private hoverPosition: number | null = null;
    private previewPosition: number | null = null;
    private lastHoverPosition: number | null = null;
    private displayMode: ChatGPTDirectoryMode = DEFAULT_SETTINGS.chatgptDirectory.mode;
    private promptLabelMode: ChatGPTDirectoryPromptLabelMode = 'head';
    private rightInsetPx = DEFAULT_CHATGPT_DIRECTORY_RIGHT_INSET_PX;
    private historyStatus: DiscoveryHistoryStatusV1 = 'unknown';
    private viewportScrollbarWidthPx = 0;
    private expanded = false;
    private userInteracting = false;
    private programmaticScrollTop: number | null = null;
    private interactionIdleTimer: number | null = null;
    private onSelect: (round: ChatGPTConversationRound) => void;
    private previewAssistant = false;
    private externalPreview: { round: ChatGPTConversationRound; anchor: DOMRect } | null = null;
    private previewMaxChars = DEFAULT_CHATGPT_DIRECTORY_PREVIEW_MAX_CHARS;
    private previewToolbarFactory: ChatGPTDirectoryPreviewToolbarFactory | null = null;
    private previewActionsFactory: ChatGPTDirectoryPreviewActionsFactory | null = null;
    private previewToolbar: MessageToolbar | null = null;
    private previewToolbarPosition: number | null = null;
    private previewCloseTimer: number | null = null;
    private previewFitFrame: number | null = null;
    private previewPointerInside = false;
    private railPointerInside = false;
    private previewDocumentPointerDown: ((event: Event) => void) | null = null;
    private previewKeyDown: ((event: KeyboardEvent) => void) | null = null;

    constructor(theme: Theme, onSelect: (round: ChatGPTConversationRound) => void, themeOverrides: UserThemeOverrides = {}) {
        this.onSelect = onSelect;
        this.appearance = createAppearanceSnapshot(theme, themeOverrides);

        const existing = document.getElementById(RAIL_ID);
        if (existing instanceof HTMLElement) existing.remove();
        const existingPreview = document.getElementById(PREVIEW_ID);
        if (existingPreview instanceof HTMLElement) existingPreview.remove();
        document.getElementById(GROUP_ID)?.remove();

        this.rootEl = document.createElement('div');
        this.rootEl.id = RAIL_ID;
        this.rootEl.className = 'aimd-chatgpt-directory-rail';
        this.rootEl.dataset.aimdRole = 'chatgpt-directory-rail';
        this.rootEl.setAttribute(AIMD_CONVERSATION_SURFACE_CONSUMER_ATTRIBUTE, '');
        this.rootEl.dataset.mode = this.displayMode;
        this.rootEl.dataset.expanded = '0';
        this.rootEl.dataset.historyStatus = this.historyStatus;
        this.rootEl.setAttribute('data-aimd-theme', theme);
        this.rootEl.style.display = 'none';
        this.shadowRoot = this.rootEl.attachShadow({ mode: 'open' });
        this.applyRightOffsetVars();

        this.railAppearanceScope = AppearanceScope.forShadowRoot(this.shadowRoot, {
            styleId: 'aimd-chatgpt-directory-rail-tokens',
        });
        this.railAppearanceScope.apply(this.appearance);
        ensureStyle(this.shadowRoot, this.getCss(), {
            id: 'aimd-chatgpt-directory-rail-base',
            cache: 'shared',
        });

        const shell = document.createElement('div');
        shell.className = 'rail';
        this.navigationControlsEl = document.createElement('div');
        this.navigationControlsEl.className = 'rail__navigation-controls';
        this.tooltipDelegate = new TooltipDelegate(this.shadowRoot, { upgradeTitles: false });
        this.listEl = document.createElement('div');
        this.listEl.className = 'rail__list';
        this.listEl.dataset.mode = this.displayMode;
        this.listEl.dataset.expanded = '0';
        this.listEl.dataset.promptLabelMode = this.promptLabelMode;
        this.listEl.addEventListener('pointerenter', () => {
            this.railPointerInside = true;
            this.clearPreviewCloseTimer();
            this.markUserInteracting();
            this.setExpanded(true);
        });
        this.listEl.addEventListener('pointerover', (event) => {
            this.railPointerInside = true;
            if (event.pointerType === 'touch') return;
            this.activateRailAnchor(event.target);
        });
        this.listEl.addEventListener('pointerleave', () => {
            this.railPointerInside = false;
            this.schedulePreviewClose();
            this.releaseUserInteractionSoon();
        });
        this.listEl.addEventListener('focusin', (event) => {
            this.markUserInteracting();
            this.setExpanded(true);
            if (!this.suppressOpenOnFocus) this.activateRailAnchor(event.target);
        });
        this.listEl.addEventListener('focusout', () => {
            this.schedulePreviewClose();
            this.releaseUserInteractionSoon();
        });
        this.listEl.addEventListener('scroll', () => {
            if (this.programmaticScrollTop === null || Math.abs(this.programmaticScrollTop - this.listEl.scrollTop) >= 1) {
                this.markUserInteracting();
                this.releaseUserInteractionSoon();
            }
            this.programmaticScrollTop = null;
            this.positionPreview();
        });
        for (const eventName of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
            this.listEl.addEventListener(eventName, () => {
                this.markUserInteracting();
                this.releaseUserInteractionSoon();
            }, { passive: true });
        }
        shell.appendChild(this.listEl);
        this.shadowRoot.appendChild(shell);

        this.previewEl = document.createElement('div');
        this.previewEl.id = PREVIEW_ID;
        this.previewEl.className = 'aimd-chatgpt-directory-preview';
        this.previewEl.tabIndex = -1;
        this.previewEl.dataset.aimdRole = 'chatgpt-directory-preview';
        this.previewEl.setAttribute(AIMD_CONVERSATION_SURFACE_CONSUMER_ATTRIBUTE, '');
        this.previewEl.dataset.open = '0';
        this.previewEl.setAttribute('data-aimd-theme', theme);
        this.previewEl.innerHTML = `<button type="button" class="aimd-chatgpt-directory-preview__back"></button><div class="aimd-chatgpt-directory-preview__title"></div><div class="aimd-chatgpt-directory-preview__body"></div><div class="aimd-chatgpt-directory-preview__footer"><div class="aimd-chatgpt-directory-preview__actions" hidden></div>${previewCreditHtml}</div>`;
        this.groupBack = this.previewEl.querySelector<HTMLButtonElement>('.aimd-chatgpt-directory-preview__back')!;
        this.groupBack.addEventListener('click', () => this.closeGroupPreview(true));
        this.previewEl.addEventListener('pointerenter', () => {
            this.previewPointerInside = true;
            this.clearPreviewCloseTimer();
            if (!this.groupPreviewKey) this.renderPreview();
        });
        this.previewEl.addEventListener('pointerleave', () => {
            this.previewPointerInside = false;
            this.schedulePreviewClose();
        });
        this.previewEl.addEventListener('focusin', () => this.clearPreviewCloseTimer());
        this.previewEl.addEventListener('focusout', () => this.schedulePreviewClose());
        this.previewAppearanceScope = AppearanceScope.forLightDomPortal(this.previewEl, {
            selector: '.aimd-chatgpt-directory-preview',
            styleId: PREVIEW_TOKEN_STYLE_ID,
        });
        this.previewAppearanceScope.apply(this.appearance);
        this.groupEl = document.createElement('div');
        this.groupEl.id = GROUP_ID;
        this.groupEl.className = 'aimd-chatgpt-directory-group';
        this.groupEl.setAttribute(AIMD_CONVERSATION_SURFACE_CONSUMER_ATTRIBUTE, '');
        this.groupEl.setAttribute('role', 'region');
        this.groupEl.setAttribute('aria-labelledby', `${GROUP_ID}-title`);
        this.groupEl.innerHTML = `<div class="aimd-chatgpt-directory-group__header"><div id="${GROUP_ID}-title" class="aimd-chatgpt-directory-group__title"></div><div class="aimd-chatgpt-directory-group__details"></div></div><ul class="aimd-chatgpt-directory-group__list"></ul>`;
        this.groupListEl = this.groupEl.querySelector('ul')!;
        this.bindGroupEvents();
        this.groupAppearanceScope = AppearanceScope.forLightDomPortal(this.groupEl, {
            selector: '.aimd-chatgpt-directory-group',
            styleId: 'aimd-chatgpt-directory-group-tokens',
        });
        this.groupAppearanceScope.apply(this.appearance);
        this.groupBack.textContent = groupBackLabel();
        this.unsubscribeGroupLocale = subscribeLocaleChange(() => {
            this.groupBack.textContent = groupBackLabel();
            this.requestGroupRender();
        });
        this.applyRightOffsetVars();
        this.syncViewportScrollbarWidth();
        window.addEventListener('resize', this.handleViewportResize, { passive: true });
        this.ensurePreviewStyle();
        getDirectoryPortalHost()?.appendChild(this.previewEl);
    }

    getElement(): HTMLElement {
        return this.rootEl;
    }

    setNavigationControls(previous: HTMLButtonElement, next: HTMLButtonElement, refresh?: HTMLButtonElement): void {
        const controls = refresh ? [refresh, previous, next] : [previous, next];
        this.navigationControls.filter(control => !controls.includes(control)).forEach(control => control.remove());
        this.navigationControls = controls;
        controls.forEach(control => control.classList.add('rail__navigation'));
        this.navigationControlsEl.replaceChildren(...controls);
        this.shadowRoot.append(this.navigationControlsEl);
    }

    ensureAttached(): void {
        const portalHost = getDirectoryPortalHost();
        if (portalHost && this.rootEl.parentElement !== portalHost) portalHost.appendChild(this.rootEl);
        this.ensurePreviewAttached();
    }

    dispose(): void {
        if (this.interactionIdleTimer !== null) {
            window.clearTimeout(this.interactionIdleTimer);
            this.interactionIdleTimer = null;
        }
        this.clearPreviewCloseTimer();
        this.removePreviewGlobalHandlers();
        if (this.previewFitFrame !== null) {
            window.cancelAnimationFrame(this.previewFitFrame);
            this.previewFitFrame = null;
        }
        this.disposePreviewToolbar();
        window.removeEventListener('resize', this.handleViewportResize as any);
        this.railAppearanceScope.dispose();
        this.tooltipDelegate.disconnect();
        this.previewAppearanceScope.dispose();
        this.groupAppearanceScope.dispose();
        this.unsubscribeGroupLocale();
        this.rootEl.remove();
        this.previewEl.remove();
        this.groupEl.remove();
    }

    setAppearance(snapshot: AppearanceSnapshot): void {
        if (areAppearanceSnapshotsEqual(this.appearance, snapshot)) return;
        this.appearance = snapshot;
        this.rootEl.setAttribute('data-aimd-theme', snapshot.theme);
        this.railAppearanceScope.apply(snapshot);
        this.previewAppearanceScope.apply(snapshot);
        this.groupAppearanceScope.apply(snapshot);
        this.previewToolbar?.setAppearance(snapshot);
    }

    setDisplayMode(mode: ChatGPTDirectoryMode): void {
        if (mode === this.displayMode) return;
        const focused = document.activeElement;
        const focusedGroupKey = this.groupEl.contains(focused)
            ? focused?.closest<HTMLElement>('.aimd-chatgpt-directory-group__row')?.dataset.roundKey
            : this.previewEl.contains(focused) ? this.groupPreviewKey ?? undefined : undefined;
        this.closeGroup(false, false);
        this.clearPreviewCloseTimer();
        this.displayMode = mode;
        this.rootEl.dataset.mode = mode;
        this.hoverPosition = null;
        this.previewPosition = null;
        this.setExpanded(false);
        this.render(focusedGroupKey);
    }

    setPromptLabelMode(mode: ChatGPTDirectoryPromptLabelMode): void {
        const next = mode === 'headTail' ? 'headTail' : 'head';
        if (next === this.promptLabelMode) return;
        this.promptLabelMode = next;
        this.listEl.dataset.promptLabelMode = this.promptLabelMode;
        this.render();
    }

    setRightInsetPx(value: number): void {
        this.rightInsetPx = normalizeRightInsetPx(value);
        this.applyRightOffsetVars();
        this.positionPreview();
    }

    setPreviewAssistant(value: boolean): void {
        const next = Boolean(value);
        if (next === this.previewAssistant) return;
        this.previewAssistant = next;
        this.renderPreview();
    }

    setScale(value: number): void {
        const scale = Math.round(Math.min(200, Math.max(50, value || 100)) / 10) / 10;
        this.rootEl.style.setProperty('--_directory-scale', String(scale));
    }

    showExternalPreview(round: ChatGPTConversationRound, anchor: DOMRect): void {
        this.clearPreviewCloseTimer();
        this.closeGroup();
        this.externalPreview = { round, anchor };
        this.previewEl.dataset.external = '1';
        this.renderPreview();
    }

    hideExternalPreview(): void {
        delete this.previewEl.dataset.external;
        this.externalPreview = null;
        this.previewEl.style.removeProperty('width');
        this.previewEl.style.removeProperty('max-height');
        this.previewPosition = null;
        this.renderPreview();
    }

    setPreviewFontSizePx(value: number): void {
        const size = normalizeChatGPTDirectoryPreviewFontSizePx(value);
        this.previewEl.style.setProperty('--_directory-preview-font-size-px', `${size}px`);
        this.renderPreview();
    }

    setPreviewMaxChars(value: number): void {
        const next = normalizeChatGPTDirectoryPreviewMaxChars(value);
        if (this.previewMaxChars === next) return;
        this.previewMaxChars = next;
        this.renderPreview();
    }

    setPreviewToolbarFactory(factory: ChatGPTDirectoryPreviewToolbarFactory | null): void {
        if (this.previewToolbarFactory === factory) return;
        this.previewToolbarFactory = factory;
        this.disposePreviewToolbar();
        this.renderPreview();
    }

    setPreviewActionsFactory(factory: ChatGPTDirectoryPreviewActionsFactory | null): void {
        this.previewActionsFactory = factory;
        this.disposePreviewToolbar();
        this.renderPreview();
    }

    setHistoryStatus(status: DiscoveryHistoryStatusV1): void {
        if (this.historyStatus === status) return;
        this.historyStatus = status;
        this.rootEl.dataset.historyStatus = status;
    }

    setRoundTimelineTimes(times: ReadonlyMap<string, DirectoryRoundTimelineTime>): void {
        if (this.times.size === times.size && [...times].every(([id, entry]) => {
            const previous = this.times.get(id);
            return previous?.time === entry.time && previous?.source === entry.source;
        })) return;
        this.times = new Map(times);
        this.requestGroupRender();
    }

    setRounds(rounds: ChatGPTConversationRound[], contentToken?: string | null): void {
        const orderChanged = rounds.length !== this.rounds.length || rounds.some((round, index) => {
            const previous = this.rounds[index];
            return round.position !== previous?.position
                || (round.assistantMessageId ?? round.messageId ?? round.id) !== (previous?.assistantMessageId ?? previous?.messageId ?? previous?.id);
        });
        const signature = contentToken ?? this.buildRoundsSignature(rounds);
        if (signature !== this.roundsSignature || orderChanged) {
            // The same ordinal can now refer to another branch or updated content.
            this.disposePreviewToolbar();
            this.roundsSignature = signature;
            this.rounds = rounds.slice();
            this.roundsByKey = new Map(rounds.map(round => [directoryRoundKey(round), round]));
            this.liveRoundsByPosition = new Map(rounds.map(round => [round.position, round]));
            if (this.openGroup?.rounds.every(round => this.roundsByKey.has(directoryRoundKey(round)))) {
                // Keep the rail, hover path and focused row stable until the user leaves the group.
                this.groupRenderPending = true;
                this.renderActiveState();
                this.renderPreview();
            } else {
                this.closeGroup(false, false);
                this.render();
            }
        }
        this.syncVisibilityFromRounds();
        // A passive history upgrade can add the active row after the tracker
        // already published its position. Follow after the new rows are visible.
        if (orderChanged) this.followActiveItem();
    }

    private syncVisibilityFromRounds(): void {
        const visible = this.rounds.length > 0;
        this.rootEl.style.display = visible ? 'block' : 'none';
        if (visible) return;
        this.previewEl.dataset.open = '0';
        this.hoverPosition = null;
        this.previewPosition = null;
        this.disposePreviewToolbar();
        this.setExpanded(false);
        this.renderHoverState();
    }

    setBookmarkedPositions(positions: Iterable<number>): void {
        const next = new Set(
            Array.from(positions)
                .map((position) => Number(position))
                .filter((position) => Number.isInteger(position) && position > 0),
        );
        if (this.arePositionSetsEqual(this.bookmarkedPositions, next)) return;
        this.bookmarkedPositions = next;
        this.renderBookmarkedState();
    }

    setActivePosition(position: number, options?: { follow?: boolean }): void {
        if (this.activePosition === position) {
            if (options?.follow !== false) this.followActiveItem();
            return;
        }
        this.activePosition = position;
        this.renderActiveState();
        if (options?.follow !== false) this.followActiveItem();
    }

    private requestGroupRender(): void {
        if (this.displayMode !== 'grouped') return;
        if (this.openGroup) this.groupRenderPending = true;
        else if (this.groupsByKey.size > 0) this.render();
    }

    private activateRailAnchor(target: EventTarget | null): void {
        if (!(target instanceof Element)) return;
        const groupButton = target.closest<HTMLButtonElement>('.rail__group');
        if (groupButton) {
            const group = this.groupsByKey.get(groupButton.dataset.groupKey ?? '');
            if (group) this.showGroup(group);
            return;
        }
        const item = target.closest<HTMLElement>('.rail__item');
        if (!item) return;
        const key = item.dataset.roundKey ?? '';
        this.closeGroup();
        const round = this.roundsByKey.get(key);
        if (!round) return;
        this.markUserInteracting();
        this.setExpanded(true);
        this.setHoverPosition(round.position);
    }

    private bindGroupEvents(): void {
        this.groupEl.addEventListener('pointerenter', () => {
            this.groupPointerInside = true;
            this.markUserInteracting();
            this.clearPreviewCloseTimer();
        });
        this.groupEl.addEventListener('pointerleave', () => {
            this.groupPointerInside = false;
            this.schedulePreviewClose();
            this.releaseUserInteractionSoon();
        });
        const previewRow = (event: Event) => {
            if (this.suppressOpenOnFocus || this.groupEl.dataset.explicitPreview === '1'
                || (event as PointerEvent).pointerType === 'touch') return;
            const key = this.getGroupEntryRow(event.target)?.dataset.roundKey;
            if (key) this.openGroupPreview(key);
        };
        this.groupListEl.addEventListener('pointerover', previewRow);
        this.groupEl.addEventListener('focusin', (event) => {
            this.clearPreviewCloseTimer();
            this.markUserInteracting();
            previewRow(event);
        });
        this.groupEl.addEventListener('focusout', () => {
            this.schedulePreviewClose();
            this.releaseUserInteractionSoon();
        });
        this.groupListEl.addEventListener('click', (event) => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            const row = target.closest<HTMLElement>('.aimd-chatgpt-directory-group__row');
            const key = row?.dataset.roundKey;
            const round = key && this.roundsByKey.get(key);
            if (!round) return;
            if (target.closest('.aimd-chatgpt-directory-group__peek')) {
                this.openGroupPreview(key);
                (this.previewEl.dataset.groupReturn === '1' ? this.groupBack : this.previewEl)
                    .focus({ preventScroll: true });
            } else if (target.closest('.aimd-chatgpt-directory-group__entry')) {
                this.closeGroup();
                this.onSelect(round);
            }
        });
        this.groupListEl.addEventListener('keydown', (event) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            const row = this.getGroupEntryRow(event.target);
            const next = event.key === 'ArrowDown' ? row?.nextElementSibling : row?.previousElementSibling;
            const entry = next?.querySelector<HTMLButtonElement>('.aimd-chatgpt-directory-group__entry');
            if (!entry) return;
            event.preventDefault();
            entry.focus();
        });
    }

    private getGroupEntryRow(target: EventTarget | null): HTMLElement | null {
        return target instanceof Element
            ? target.closest('.aimd-chatgpt-directory-group__entry')?.closest<HTMLElement>('.aimd-chatgpt-directory-group__row') ?? null
            : null;
    }

    private showGroup(group: DirectoryRoundGroup): void {
        if (this.displayMode !== 'grouped') return;
        if (!group.rounds.every(round => this.roundsByKey.has(directoryRoundKey(round)))) {
            this.closeGroup();
            return;
        }
        this.clearPreviewCloseTimer();
        this.markUserInteracting();
        if (this.openGroup?.key === group.key) return;
        this.groupButtonsByKey.get(this.openGroup?.key ?? '')?.setAttribute('aria-expanded', 'false');
        this.openGroup = group;
        this.groupPreviewKey = null;
        this.hoverPosition = null;
        this.previewPosition = null;
        this.externalPreview = null;
        delete this.previewEl.dataset.external;
        this.renderHoverState();
        this.groupButtonsByKey.get(group.key)?.setAttribute('aria-expanded', 'true');
        this.groupEl.querySelector<HTMLElement>('.aimd-chatgpt-directory-group__title')!.textContent = groupTitle(group);
        this.groupEl.querySelector<HTMLElement>('.aimd-chatgpt-directory-group__details')!.textContent = groupDetails(group);
        this.groupListEl.replaceChildren(...group.rounds.map(round => createGroupRow(round, this.renderedTimes, resolveDirectoryEntryText(round))));
        this.groupListEl.scrollTop = 0;
        this.groupEl.dataset.open = '1';
        this.renderGroupRowStates();
        this.renderPreview();
    }

    private openGroupPreview(key: string): void {
        if (!this.openGroup || this.groupPreviewKey === key || !this.roundsByKey.has(key)) return;
        this.clearPreviewCloseTimer();
        this.groupPreviewKey = key;
        this.renderGroupRowStates();
        this.renderPreview();
    }

    private closeGroupPreview(restoreFocus: boolean): void {
        const key = this.groupPreviewKey;
        if (!key) return;
        this.groupPreviewKey = null;
        this.previewPointerInside = false;
        this.renderGroupRowStates();
        this.renderPreview();
        if (restoreFocus) {
            const row = Array.from(this.groupListEl.children).find(child => (child as HTMLElement).dataset.roundKey === key);
            const entry = row?.querySelector<HTMLButtonElement>('.aimd-chatgpt-directory-group__entry');
            this.focusWithoutOpening(entry);
        }
    }

    private closeGroup(restoreFocus = false, applyPending = true): void {
        const group = this.openGroup;
        if (!group) return;
        this.openGroup = null;
        this.groupPreviewKey = null;
        this.groupPointerInside = false;
        this.previewPointerInside = false;
        this.groupEl.dataset.open = '0';
        delete this.groupEl.dataset.replaced;
        delete this.previewEl.dataset.groupReturn;
        this.groupListEl.replaceChildren();
        this.groupButtonsByKey.get(group.key)?.setAttribute('aria-expanded', 'false');
        this.renderPreview();
        if (this.groupRenderPending) {
            this.groupRenderPending = false;
            if (applyPending) this.render();
        }
        if (restoreFocus) {
            const groupMember = this.roundsByKey.get(directoryRoundKey(group.rounds[0]!));
            this.focusWithoutOpening(this.groupButtonsByKey.get(group.key) ?? this.getRailTarget(groupMember?.position ?? 0));
        }
    }

    private focusWithoutOpening(target: HTMLElement | null | undefined): void {
        this.suppressOpenOnFocus = true;
        try { target?.focus({ preventScroll: true }); }
        finally { this.suppressOpenOnFocus = false; }
    }

    private buildRoundsSignature(rounds: ChatGPTConversationRound[]): string {
        return rounds
            .map((round) => [
                round.position,
                round.id ?? '',
                round.messageId ?? '',
                round.userPrompt ?? '',
                round.preview ?? '',
                round.assistantContent ?? '',
            ].join(':'))
            .join('|');
    }

    private arePositionSetsEqual(left: Set<number>, right: Set<number>): boolean {
        if (left.size !== right.size) return false;
        for (const value of left) {
            if (!right.has(value)) return false;
        }
        return true;
    }

    private render(focusRoundKey?: string): void {
        const scrollTop = this.listEl.scrollTop;
        const focusedData = this.shadowRoot.activeElement instanceof HTMLElement ? this.shadowRoot.activeElement.dataset : null;
        const focusedGroupMember = this.groupsByKey.get(focusedData?.groupKey ?? '')?.rounds[0];
        const focusedKey = focusRoundKey ?? focusedData?.roundKey ?? (focusedGroupMember ? directoryRoundKey(focusedGroupMember) : '');
        const focusedRound = this.roundsByKey.get(focusedKey);
        const { groups, recent } = this.displayMode === 'grouped'
            ? groupDirectoryRounds(this.rounds, this.times)
            : { groups: [], recent: this.rounds };
        const positionAfterUpdate = (position: number | null): number | null => {
            if (position === null) return null;
            const round = this.roundsByPosition.get(position);
            const retained = round && this.roundsByKey.get(directoryRoundKey(round));
            // A still-hovered recent slot may display a regenerated reply at the same position.
            return retained?.position ?? (recent.some(candidate => candidate.position === position) ? position : null);
        };
        this.hoverPosition = positionAfterUpdate(this.hoverPosition);
        this.previewPosition = positionAfterUpdate(this.previewPosition);
        this.listEl.replaceChildren();
        this.itemsByPosition.clear();
        this.railTargetsByKey.clear();
        this.groupButtonsByKey.clear();
        this.groupsByKey.clear();
        this.roundsByPosition = this.liveRoundsByPosition;
        this.renderedTimes = this.times;
        this.rootEl.dataset.grouped = this.listEl.dataset.grouped = this.previewEl.dataset.compactRail = groups.length > 0 ? '1' : '0';
        for (const group of groups) {
            this.groupsByKey.set(group.key, group);
            const button = this.createGroupButton(group);
            this.groupButtonsByKey.set(group.key, button);
            for (const round of group.rounds) this.railTargetsByKey.set(directoryRoundKey(round), button);
            this.listEl.appendChild(button);
        }

        for (const round of recent) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'rail__item';
            button.dataset.roundKey = directoryRoundKey(round);
            button.dataset.position = String(round.position);
            button.dataset.active = round.position === this.activePosition ? '1' : '0';
            button.dataset.bookmarked = this.bookmarkedPositions.has(round.position) ? '1' : '0';
            const entryText = resolveDirectoryEntryText(round);
            button.setAttribute('aria-label', `#${round.position} ${entryText}`);
            button.addEventListener('click', () => this.onSelect(round));
            const index = document.createElement('span');
            index.className = 'rail__index';
            index.textContent = `#${round.position}`;
            const label = document.createElement('span');
            label.className = 'rail__label';
            label.textContent = formatExpandedLabel(entryText, this.promptLabelMode);
            button.append(index, label);
            this.itemsByPosition.set(round.position, button);
            this.railTargetsByKey.set(directoryRoundKey(round), button);
            this.listEl.appendChild(button);
        }
        this.activeRailTarget = this.getRailTarget(this.activePosition);

        this.lastHoverPosition = null;
        this.renderHoverState();
        this.renderBookmarkedState();
        this.renderPreview();
        this.listEl.scrollTop = scrollTop;
        this.programmaticScrollTop = this.listEl.scrollTop;
        const focusedGroup = this.groupButtonsByKey.get(focusedData?.groupKey ?? '');
        const focusedTarget = focusedGroup ?? this.getRailTarget(focusedRound?.position ?? 0);
        this.focusWithoutOpening(focusedTarget);
    }

    private createGroupButton(group: DirectoryRoundGroup): HTMLButtonElement {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'rail__group';
        button.dataset.groupKey = group.key;
        button.dataset.active = group.rounds.some(round => round.position === this.activePosition) ? '1' : '0';
        button.setAttribute('aria-controls', GROUP_ID);
        button.setAttribute('aria-expanded', 'false');
        const title = groupTitle(group);
        const details = groupDetails(group);
        button.setAttribute('aria-label', `${title}, ${details}`);
        button.addEventListener('click', (event) => {
            this.showGroup(group);
            if (event.detail === 0) this.groupListEl.querySelector<HTMLButtonElement>('.aimd-chatgpt-directory-group__entry')?.focus();
        });
        return button;
    }

    private handleViewportResize = (): void => {
        this.syncViewportScrollbarWidth();
        this.positionPreview();
        this.schedulePreviewFit();
    };

    private syncViewportScrollbarWidth(): void {
        const innerWidth = window.innerWidth || 0;
        const clientWidth = document.documentElement?.clientWidth || innerWidth;
        const next = Math.max(0, Math.round(innerWidth - clientWidth));
        if (next === this.viewportScrollbarWidthPx) return;
        this.viewportScrollbarWidthPx = next;
        this.applyRightOffsetVars();
    }

    private applyRightOffsetVars(): void {
        const inset = `${this.rightInsetPx}px`;
        const scrollbar = `${this.viewportScrollbarWidthPx}px`;
        this.rootEl.style.setProperty('--_directory-user-right-inset', inset);
        this.rootEl.style.setProperty('--_directory-scrollbar-width', scrollbar);
        this.previewEl?.style.setProperty('--_directory-user-right-inset', inset);
        this.previewEl?.style.setProperty('--_directory-scrollbar-width', scrollbar);
    }

    private renderBookmarkedState(): void {
        if (this.previewToolbarPosition !== null) this.previewToolbar?.setActionActive('bookmark_toggle', this.bookmarkedPositions.has(this.previewToolbarPosition));
        for (const item of Array.from(this.listEl.querySelectorAll<HTMLElement>('.rail__item'))) {
            item.dataset.bookmarked = this.bookmarkedPositions.has(Number(item.dataset.position)) ? '1' : '0';
        }
        this.renderGroupRowStates();
    }

    private renderActiveState(): void {
        const previous = this.activeRailTarget;
        const active = this.getRailTarget(this.activePosition);
        if (previous !== active) {
            if (previous) previous.dataset.active = '0';
            if (active) active.dataset.active = '1';
            this.activeRailTarget = active;
        }
        this.renderGroupRowStates();
    }

    private renderGroupRowStates(): void {
        for (const row of Array.from(this.groupListEl.children) as HTMLElement[]) {
            const key = row.dataset.roundKey ?? '';
            const round = this.roundsByKey.get(key);
            if (!round) continue;
            row.dataset.active = round.position === this.activePosition ? '1' : '0';
            row.dataset.bookmarked = this.bookmarkedPositions.has(round.position) ? '1' : '0';
            row.dataset.previewing = key === this.groupPreviewKey ? '1' : '0';
        }
    }

    private getRailTarget(position: number): HTMLElement | undefined {
        const round = this.liveRoundsByPosition.get(position);
        return round && this.railTargetsByKey.get(directoryRoundKey(round));
    }

    private followActiveItem(): void {
        if (this.userInteracting || this.openGroup || !this.activePosition) return;
        const item = this.getRailTarget(this.activePosition);
        if (!item) return;
        const desired = item.offsetTop + item.offsetHeight / 2 - this.listEl.clientHeight / 2;
        const max = Math.max(0, this.listEl.scrollHeight - this.listEl.clientHeight);
        const next = Math.max(0, Math.min(max, desired));
        if (Math.abs(this.listEl.scrollTop - next) < 1) return;
        this.listEl.scrollTop = next;
        this.programmaticScrollTop = this.listEl.scrollTop;
        this.positionPreview();
    }

    private markUserInteracting(): void {
        this.userInteracting = true;
        if (this.interactionIdleTimer !== null) {
            window.clearTimeout(this.interactionIdleTimer);
            this.interactionIdleTimer = null;
        }
    }

    private releaseUserInteractionSoon(): void {
        if (this.interactionIdleTimer !== null) window.clearTimeout(this.interactionIdleTimer);
        this.interactionIdleTimer = window.setTimeout(() => {
            this.userInteracting = false;
            this.interactionIdleTimer = null;
            this.followActiveItem();
        }, USER_INTERACTION_IDLE_MS);
    }

    private setHoverPosition(position: number | null): void {
        const nextPosition = Number.isFinite(position) ? position : null;
        if (nextPosition === null) {
            this.clearRailHover();
            return;
        }
        if (this.hoverPosition === nextPosition && this.previewPosition === nextPosition) return;
        this.clearPreviewCloseTimer();
        this.hoverPosition = nextPosition;
        this.previewPosition = nextPosition;
        this.renderHoverState();
        this.renderPreview();
    }

    private clearRailHover(): void {
        if (this.hoverPosition !== null) {
            this.hoverPosition = null;
            this.renderHoverState();
        }
        this.schedulePreviewClose();
    }

    private setExpanded(expanded: boolean): void {
        const nextExpanded = this.displayMode === 'expanded' && expanded;
        if (this.expanded === nextExpanded) return;
        this.expanded = nextExpanded;
        this.rootEl.dataset.expanded = this.expanded ? '1' : '0';
        this.listEl.dataset.expanded = this.expanded ? '1' : '0';
    }

    private renderHoverState(): void {
        this.listEl.dataset.mode = this.displayMode;
        this.listEl.dataset.expanded = this.expanded ? '1' : '0';
        this.listEl.dataset.hasHover = this.hoverPosition === null ? '0' : '1';
        if (this.lastHoverPosition === this.hoverPosition) return;
        this.clearHoverRange(this.lastHoverPosition);
        this.applyHoverRange(this.hoverPosition);
        this.lastHoverPosition = this.hoverPosition;
    }

    private clearHoverRange(position: number | null): void {
        if (position === null) return;
        for (let next = position - HOVER_RADIUS; next <= position + HOVER_RADIUS; next += 1) {
            const item = this.itemsByPosition.get(next);
            if (!item) continue;
            delete item.dataset.proximity;
            delete item.dataset.hovered;
        }
    }

    private applyHoverRange(position: number | null): void {
        if (position === null) return;
        for (let next = position - HOVER_RADIUS; next <= position + HOVER_RADIUS; next += 1) {
            const item = this.itemsByPosition.get(next);
            if (!item) continue;
            const distance = Math.abs(next - position);
            item.dataset.proximity = String(distance);
            if (distance === 0) item.dataset.hovered = '1';
        }
    }

    private renderPreview(): void {
        this.ensurePreviewAttached();
        const position = this.previewPosition;
        const groupedRound = this.groupPreviewKey ? this.roundsByKey.get(this.groupPreviewKey) : null;
        const round = this.externalPreview?.round ?? groupedRound ?? (position == null ? null : this.roundsByPosition.get(position));
        if (!round) {
            this.previewEl.dataset.open = '0';
            this.previewPosition = null;
            if (this.openGroup) this.installPreviewGlobalHandlers();
            else this.removePreviewGlobalHandlers();
            this.disposePreviewToolbar();
            this.positionPreview();
            return;
        }
        const title = this.previewEl.querySelector<HTMLElement>('.aimd-chatgpt-directory-preview__title');
        const body = this.previewEl.querySelector<HTMLElement>('.aimd-chatgpt-directory-preview__body');
        const previewText = this.buildPreviewText(round);
        if (title) title.textContent = `#${round.position}`;
        if (body) {
            body.replaceChildren();
            const parts = this.buildPreviewParts(round);
            for (const part of parts) {
                const section = document.createElement('div');
                section.className = 'aimd-chatgpt-directory-preview__section';
                if (parts.length > 1) {
                    const label = document.createElement('div');
                    label.className = 'aimd-chatgpt-directory-preview__label';
                    label.textContent = part.label;
                    section.appendChild(label);
                }
                const text = document.createElement('div');
                text.textContent = part.text;
                section.appendChild(text);
                body.appendChild(section);
            }
        }
        this.previewEl.style.setProperty('--_directory-preview-width', `${resolvePreviewWidth(previewText)}px`);
        this.renderPreviewActions(round);
        this.previewEl.dataset.open = '1';
        this.installPreviewGlobalHandlers();
        this.positionPreview();
        if (!this.previewAssistant) this.fitPreviewBody(body);
        this.schedulePreviewFit();
    }

    private ensurePreviewAttached(): void {
        this.previewAppearanceScope.apply(this.appearance);
        this.ensurePreviewStyle();
        const portalHost = getDirectoryPortalHost();
        if (!portalHost) return;
        if (this.previewEl.parentElement !== portalHost) portalHost.appendChild(this.previewEl);
        if (this.groupEl.parentElement !== portalHost) portalHost.insertBefore(this.groupEl, this.previewEl);
    }

    private ensurePreviewStyle(options: { force?: boolean } = {}): void {
        let style = document.getElementById(PREVIEW_STYLE_ID) as HTMLStyleElement | null;
        if (!style) {
            style = document.createElement('style');
            style.id = PREVIEW_STYLE_ID;
            document.head.appendChild(style);
        }
        if (!options.force && style.textContent) return;
        style.textContent = this.getPreviewCss();
    }

    private buildPreviewParts(round: ChatGPTConversationRound): Array<{ label: string; text: string }> {
        const truncate = (text: string) => {
            const chars = Array.from(text.trim());
            return chars.length <= this.previewMaxChars ? text.trim() : `${chars.slice(0, this.previewMaxChars - 1).join('')}…`;
        };
        if (!this.previewAssistant || !round.userPrompt.trim()) {
            return [{ label: '', text: truncate(resolveDirectoryEntryText(round)) }];
        }
        return [
            { label: t('exportUserLabel'), text: truncate(round.userPrompt) },
            { label: t('exportAssistantLabel'), text: truncate(round.assistantContent) },
        ].filter(part => part.text);
    }

    private buildPreviewText(round: ChatGPTConversationRound): string {
        return this.buildPreviewParts(round).map(part => part.text).join('\n\n');
    }

    private renderPreviewActions(round: ChatGPTConversationRound): void {
        const actionsRoot = this.previewEl.querySelector<HTMLElement>('.aimd-chatgpt-directory-preview__actions');
        if (!actionsRoot) return;
        if (this.previewToolbar && this.previewToolbarPosition === round.position) return;
        this.disposePreviewToolbar();
        actionsRoot.replaceChildren();
        const actions = this.previewActionsFactory?.(round) ?? [];
        const toolbar = this.previewToolbarFactory ? this.previewToolbarFactory(round) : actions.length ? new MessageToolbar(this.appearance.theme, actions, {
            showStats: false, showTimestamp: false, themeOverrides: this.appearance.overrides, variant: 'bare',
        }) : null;
        actionsRoot.hidden = !toolbar;
        if (!toolbar) return;
        toolbar.setAppearance(this.appearance);
        toolbar.setPlacement('actionbar');
        const host = toolbar.getElement();
        host.dataset.aimdRole = 'directory-preview-toolbar';
        host.addEventListener('aimd-toolbar-interaction', () => this.schedulePreviewClose());
        host.setAttribute(AIMD_CONVERSATION_SURFACE_CONSUMER_ATTRIBUTE, '');
        actionsRoot.appendChild(host);
        this.previewToolbar = toolbar;
        this.previewToolbarPosition = round.position;
        toolbar.setActionActive('bookmark_toggle', this.bookmarkedPositions.has(round.position));
    }

    private disposePreviewToolbar(): void {
        const host = this.previewToolbar?.getElement();
        this.previewToolbar?.dispose();
        this.previewToolbar = null;
        this.previewToolbarPosition = null;
        host?.remove();
    }

    private fitPreviewBody(body: HTMLElement | null): void {
        if (!body || body.clientHeight <= 0 || body.scrollHeight <= body.clientHeight) return;
        const chars = Array.from((body.textContent ?? '').replace(/…$/, ''));
        let low = 1;
        let high = chars.length;
        let best = '';
        while (low <= high) {
            const middle = Math.floor((low + high) / 2);
            const candidate = `${chars.slice(0, middle).join('')}…`;
            body.textContent = candidate;
            if (body.scrollHeight <= body.clientHeight + 1) {
                best = candidate;
                low = middle + 1;
            } else {
                high = middle - 1;
            }
        }
        if (best) body.textContent = best;
    }

    private schedulePreviewFit(): void {
        if (this.previewFitFrame !== null || this.previewEl.dataset.open !== '1') return;
        this.previewFitFrame = window.requestAnimationFrame(() => {
            this.previewFitFrame = null;
            if (!this.previewAssistant) this.fitPreviewBody(this.previewEl.querySelector<HTMLElement>('.aimd-chatgpt-directory-preview__body'));
            this.positionPreview();
        });
    }

    private installPreviewGlobalHandlers(): void {
        if (this.previewDocumentPointerDown) return;
        this.previewDocumentPointerDown = (event: Event) => {
            if (this.previewToolbar?.ownsEvent(event)) return;
            const target = event.target;
            if (target instanceof Node && (this.previewEl.contains(target) || this.rootEl.contains(target) || this.groupEl.contains(target))) return;
            this.closeGroup();
            this.externalPreview = null;
            this.previewPosition = null;
            this.hoverPosition = null;
            this.setExpanded(false);
            this.renderHoverState();
            this.previewEl.dataset.open = '0';
            this.disposePreviewToolbar();
        };
        this.previewKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.isComposing) return;
            if (this.previewToolbar?.dismissTransient()) { event.preventDefault(); event.stopPropagation(); return; }
            if (this.openGroup) {
                event.preventDefault();
                event.stopPropagation();
                if (this.groupPreviewKey) this.closeGroupPreview(true);
                else this.closeGroup(true);
                return;
            }
            this.externalPreview = null;
            this.previewPosition = null;
            this.hoverPosition = null;
            this.setExpanded(false);
            this.renderHoverState();
            this.previewEl.dataset.open = '0';
            this.disposePreviewToolbar();
        };
        document.addEventListener('pointerdown', this.previewDocumentPointerDown, true);
        window.addEventListener('keydown', this.previewKeyDown, true);
    }

    private removePreviewGlobalHandlers(): void {
        if (this.previewDocumentPointerDown) {
            document.removeEventListener('pointerdown', this.previewDocumentPointerDown, true);
            this.previewDocumentPointerDown = null;
        }
        if (this.previewKeyDown) {
            window.removeEventListener('keydown', this.previewKeyDown, true);
            this.previewKeyDown = null;
        }
    }

    private clearPreviewCloseTimer(): void {
        if (this.previewCloseTimer === null) return;
        window.clearTimeout(this.previewCloseTimer);
        this.previewCloseTimer = null;
    }

    private schedulePreviewClose(): void {
        this.clearPreviewCloseTimer();
        this.previewCloseTimer = window.setTimeout(() => {
            this.previewCloseTimer = null;
            if (this.previewToolbar?.hasActiveInteraction() || this.previewPointerInside || this.railPointerInside
                || this.groupPointerInside || this.groupEl.contains(document.activeElement)
                || this.listEl.contains(this.shadowRoot.activeElement)
                || this.previewEl.contains(document.activeElement)) return;
            this.closeGroup();
            this.hoverPosition = null;
            this.setExpanded(false);
            this.renderHoverState();
            this.externalPreview = null;
            this.previewPosition = null;
            this.previewEl.dataset.open = '0';
            this.removePreviewGlobalHandlers();
            this.disposePreviewToolbar();
        }, PREVIEW_CLOSE_DELAY_MS);
    }

    private positionPreview(): void {
        if (!this.openGroup && this.previewEl.dataset.open !== '1') return;
        const railRect = this.externalPreview?.anchor ?? (this.rootEl.shadowRoot?.querySelector<HTMLElement>('.rail')?.getBoundingClientRect() || this.rootEl.getBoundingClientRect());

        const windowWidth = window.innerWidth || document.documentElement.clientWidth || 1024;
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 768;
        const computed = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(this.previewEl) : null;
        const reserved = Number.parseFloat(computed?.getPropertyValue('--_aimd-page-right-reserved') ?? '') || 0;
        const viewportWidth = Math.max(1, windowWidth - reserved);
        const gap = Number.parseFloat(computed?.getPropertyValue('--_directory-preview-gap') ?? '') || 12;
        const gutter = Number.parseFloat(computed?.getPropertyValue('--_directory-preview-gutter') ?? '') || 12;
        const availableLeft = Math.max(0, railRect.left - gap - gutter);
        const availableRight = Math.max(0, viewportWidth - railRect.right - gap - gutter);
        if (this.openGroup && !this.externalPreview) {
            this.positionGroupSurfaces(railRect, availableLeft, availableRight, viewportHeight, gap, gutter);
            return;
        }
        if (this.externalPreview && Math.max(availableLeft, availableRight) < 240) {
            const width = Math.max(0, viewportWidth - gutter * 2);
            this.previewEl.style.maxWidth = `${width}px`;
            this.previewEl.style.width = `${width}px`;
            this.previewEl.style.boxSizing = 'border-box';
            this.previewEl.style.maxHeight = `${Math.max(80, viewportHeight - railRect.bottom - gap - gutter)}px`;
            this.previewEl.style.left = `${gutter}px`;
            this.previewEl.style.top = `${Math.min(railRect.bottom + gap, viewportHeight - 100)}px`;
            return;
        }
        this.previewEl.style.removeProperty('width');
        this.previewEl.style.removeProperty('max-height');
        const placeLeft = availableLeft >= availableRight;
        const available = Math.min(viewportWidth * PREVIEW_MAX_VIEWPORT_RATIO, placeLeft ? availableLeft : availableRight);
        this.previewEl.style.maxWidth = `${available}px`;
        const previewRect = this.previewEl.getBoundingClientRect();
        const width = Math.min(previewRect.width || 280, available);
        const leftOfRail = railRect.left - gap - width;
        const rightOfRail = railRect.right + gap;
        const preferredLeft = placeLeft ? leftOfRail : rightOfRail;
        const left = Math.min(Math.max(gutter, preferredLeft), Math.max(gutter, viewportWidth - width - gutter));
        this.previewEl.style.left = `${Math.round(left)}px`;
        this.previewEl.style.right = 'auto';
        const height = previewRect.height || 64;
        const top = Math.min(
            Math.max(gutter, (viewportHeight - height) / 2),
            Math.max(gutter, viewportHeight - height - gutter),
        );
        this.previewEl.style.top = `${Math.round(top)}px`;
        this.previewEl.style.transform = 'none';
    }

    private positionGroupSurfaces(
        railRect: DOMRect,
        availableLeft: number,
        availableRight: number,
        viewportHeight: number,
        gap: number,
        gutter: number,
    ): void {
        const placeLeft = availableLeft >= availableRight;
        const available = placeLeft ? availableLeft : availableRight;
        const groupWidth = Math.min(GROUP_WIDTH_PX, available);
        const groupLeft = placeLeft ? railRect.left - gap - groupWidth : railRect.right + gap;
        const roomForPreview = available - groupWidth - gap;
        const compact = roomForPreview < GROUP_PREVIEW_MIN_WIDTH_PX;
        const groupReplaced = compact && this.groupPreviewKey !== null;
        this.groupEl.dataset.explicitPreview = compact || window.matchMedia?.('(hover: none)').matches ? '1' : '0';
        this.groupEl.dataset.replaced = groupReplaced ? '1' : '0';
        this.previewEl.dataset.groupReturn = groupReplaced ? '1' : '0';
        const maxHeight = Math.max(0, viewportHeight - gutter * 2);
        this.groupEl.style.width = `${Math.round(groupWidth)}px`;
        this.groupEl.style.left = `${Math.round(groupLeft)}px`;
        this.groupEl.style.maxHeight = `${maxHeight}px`;
        const button = this.groupButtonsByKey.get(this.openGroup?.key ?? '')?.getBoundingClientRect() ?? railRect;
        const groupHeight = this.groupEl.getBoundingClientRect().height;
        const groupTop = Math.max(gutter, Math.min(button.top + (button.height - groupHeight) / 2, viewportHeight - groupHeight - gutter));
        this.groupEl.style.top = `${Math.round(groupTop)}px`;
        if (this.previewEl.dataset.open !== '1') return;

        const previewWidth = compact ? groupWidth : roomForPreview;
        this.previewEl.style.maxWidth = `${Math.round(previewWidth)}px`;
        this.previewEl.style.maxHeight = `${maxHeight}px`;
        if (compact) this.previewEl.style.width = `${Math.round(previewWidth)}px`;
        else this.previewEl.style.removeProperty('width');
        const preview = this.previewEl.getBoundingClientRect();
        const left = compact ? groupLeft : placeLeft ? groupLeft - gap - preview.width : groupLeft + groupWidth + gap;
        const top = Math.max(gutter, Math.min(groupTop, viewportHeight - preview.height - gutter));
        this.previewEl.style.left = `${Math.round(left)}px`;
        this.previewEl.style.top = `${Math.round(top)}px`;
        this.previewEl.style.right = 'auto';
        this.previewEl.style.transform = 'none';
    }

    private getPreviewCss(): string {
        return `.aimd-chatgpt-directory-preview {
  --_directory-preview-width: 360px;
  --_directory-preview-gap: var(--aimd-space-3);
  --_directory-preview-gutter: var(--aimd-space-3);
  position: fixed;
  right: calc(var(--_aimd-page-right-reserved, 0px) + var(--aimd-space-2) + var(--aimd-space-4) + var(--aimd-space-6) + var(--_directory-scrollbar-width, 0px) + var(--_directory-user-right-inset, ${DEFAULT_CHATGPT_DIRECTORY_RIGHT_INSET_PX}px));
  left: 0;
  right: auto;
  top: 0;
  width: var(--_directory-preview-width);
  max-width: min(var(--_directory-preview-width), 65vw, calc(100vw - (var(--aimd-space-3) * 2)));
  padding: var(--aimd-space-4);
  border-radius: var(--aimd-radius-xl);
  background: var(--aimd-bg-surface);
  color: var(--aimd-text-primary);
  box-shadow: var(--aimd-shadow-sm);
  border: 1px solid var(--aimd-border-subtle);
  pointer-events: none;
  visibility: hidden;
  opacity: 0;
  transform: none;
  z-index: var(--aimd-z-tooltip);
  font-family: var(--aimd-font-family-sans);
  box-sizing: border-box;
  max-height: calc(100vh - (var(--aimd-space-3) * 2));
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.aimd-chatgpt-directory-preview[data-open="1"] {
  pointer-events: auto;
  visibility: visible;
  opacity: 1;
}
.aimd-chatgpt-directory-preview__title {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  min-height: var(--aimd-size-control-compact);
  padding: 0 var(--aimd-space-2);
  border-radius: var(--aimd-radius-full);
  background: var(--aimd-interactive-selected);
  color: var(--aimd-text-accent);
  font-size: var(--aimd-text-item);
  font-weight: var(--aimd-font-semibold);
  font-variant-numeric: tabular-nums;
  line-height: var(--aimd-leading-label);
  margin-bottom: var(--aimd-space-2);
}
.aimd-chatgpt-directory-preview__body {
  color: var(--aimd-text-primary);
  font-size: var(--_directory-preview-font-size-px, var(--aimd-font-size-sm));
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  flex: 1 1 auto;
  min-height: 0;
  max-height: 55vh;
  overflow: auto;
}
.aimd-chatgpt-directory-preview__section + .aimd-chatgpt-directory-preview__section {
  margin-top: var(--aimd-space-3);
  padding-top: var(--aimd-space-3);
  border-top: 1px solid var(--aimd-border-subtle);
}
.aimd-chatgpt-directory-preview__label {
  margin-bottom: var(--aimd-space-2);
  font-size: var(--aimd-text-xs);
  font-weight: var(--aimd-font-medium);
  color: var(--aimd-text-secondary);
}
${getPreviewCreditCss('.aimd-chatgpt-directory-preview')}
.aimd-chatgpt-directory-preview__footer { display:flex; flex-wrap:wrap; align-items:end; justify-content:flex-end; gap:var(--aimd-space-1) var(--aimd-space-2); }
.aimd-chatgpt-directory-preview__footer .aimd-preview-credit-slot { flex:1 0 10rem; }
.aimd-chatgpt-directory-preview__actions[hidden] { display:none; }
.aimd-chatgpt-directory-preview__actions {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--aimd-space-3);
  pointer-events: auto;
}
@media (max-width: 560px) {
  .aimd-chatgpt-directory-preview:not([data-external="1"]):not([data-compact-rail="1"]) { display: none; }
}

${directoryGroupCss}
`;
    }

    private getCss(): string {
        return `
:host {
  position: fixed;
  top: 50%;
  --_directory-right: calc(var(--_aimd-page-right-reserved, 0px) + var(--aimd-space-2) + var(--_directory-scrollbar-width, 0px) + var(--_directory-user-right-inset, ${DEFAULT_CHATGPT_DIRECTORY_RIGHT_INSET_PX}px));
  right: var(--_directory-right);
  /* Leave room for the drawer and its top tooltip, independent of rail zoom. */
  --_directory-dock-bottom: calc(var(--aimd-size-control-icon-toolbar) * 2 + var(--aimd-space-4));
  z-index: var(--aimd-z-panel);
  pointer-events: none;
  display: block;
  font-family: var(--aimd-font-family-sans);
  width: calc(var(--aimd-space-4) + var(--aimd-space-6));
}
:host([data-mode="expanded"][data-expanded="1"]) {
  width: fit-content;
  /* Leave a readable column beside enlarged labels for the message preview. */
  max-width: calc((100vw - var(--_directory-right) - min(40vw, var(--aimd-size-control-icon-panel) * 8)) / var(--_directory-scale, 1));
}
.rail {
  --_directory-reserve: var(--_directory-dock-bottom);
  --_directory-dock-count: 1;
  --_directory-list-max-height: max(0px, min(78vh, 920px, 100vh - var(--_directory-reserve) - var(--aimd-space-2)) / var(--_directory-scale, 1));
  /* Keep short lists centered. Lift only the portion that would reach the dock. */
  --_directory-lift: max(0px, 50% * var(--_directory-scale, 1) + var(--_directory-reserve) - 50vh);
  --_directory-dock-height: calc(var(--aimd-size-control-icon-toolbar) * var(--_directory-dock-count) + var(--aimd-space-1) / 2 * (var(--_directory-dock-count) - 1));
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--aimd-space-1);
  transform: translateY(calc(-50% - var(--_directory-lift))) scale(var(--_directory-scale, 1));
  transform-origin: right center;
  pointer-events: auto;
}
.rail__navigation {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: var(--aimd-size-control-icon-toolbar);
  height: var(--aimd-size-control-icon-toolbar);
  border-radius: var(--aimd-radius-full);
  color: var(--aimd-text-secondary);
  cursor: pointer;
}
.rail__navigation-controls {
  position: fixed;
  right: var(--_directory-right);
  bottom: var(--_directory-dock-bottom);
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  align-self: flex-end;
  gap: calc(var(--aimd-space-1) / 2);
}
.rail__navigation-controls:not(:has(.rail__navigation:not([hidden]))) { display: none; }
.rail__navigation:hover:not(:disabled), .rail__navigation:focus-visible {
  background: var(--aimd-button-icon-hover);
  color: var(--aimd-text-primary);
}
.rail__navigation:focus-visible { outline: 2px solid var(--aimd-focus-ring); outline-offset: 2px; }
.rail__navigation:disabled { opacity: 0.4; cursor: default; }
.rail__navigation[hidden] { display: none; }
.rail__navigation .aimd-chatgpt-message-stepper__icon { display: inline-flex; }
.rail__navigation svg { width: var(--aimd-size-control-glyph-panel); height: var(--aimd-size-control-glyph-panel); }
.rail__navigation[data-action="previous-message"] svg { transform: rotate(-90deg); }
.rail__navigation[data-action="next-message"] svg { transform: rotate(90deg); }
.rail__navigation .aimd-chatgpt-message-stepper__settings { display: none; }
.rail__list {
  position: relative;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: calc(var(--aimd-space-1) / 2);
  width: 100%;
  padding: var(--aimd-space-1) 0;
  min-height: min(calc(var(--aimd-space-3) * 6), var(--_directory-list-max-height));
  max-height: var(--_directory-list-max-height);
  overscroll-behavior: contain;
  overflow: hidden auto;
  scrollbar-width: none;
}
.rail:has(+ .rail__navigation-controls .rail__navigation:not([hidden])) {
  --_directory-reserve: calc(var(--_directory-dock-bottom) + var(--_directory-dock-height) + var(--aimd-space-2));
}
.rail:has(+ .rail__navigation-controls .rail__navigation:not([hidden]) ~ .rail__navigation:not([hidden])) {
  --_directory-dock-count: 2;
}
.rail:has(+ .rail__navigation-controls .rail__navigation:not([hidden]) ~ .rail__navigation:not([hidden]) ~ .rail__navigation:not([hidden])) {
  --_directory-dock-count: 3;
}
@media (max-height: 420px) {
  .rail { --_directory-dock-height: var(--aimd-size-control-icon-toolbar); }
  .rail__navigation-controls {
    flex-direction: row;
    align-items: center;
    border-radius: var(--aimd-radius-full);
    background: var(--aimd-bg-surface);
    box-shadow: var(--aimd-shadow-sm);
  }
}
@media (max-height: 180px) {
  /* In very short windows keep the dock beside the drawer tooltip. */
  :host { --_directory-dock-bottom: calc(var(--aimd-size-control-icon-toolbar) + var(--aimd-space-3)); }
  .rail__navigation-controls {
    right: clamp(var(--_directory-right),
      var(--_directory-right) + var(--aimd-size-control-icon-toolbar) * 3,
      100vw - var(--aimd-size-control-icon-toolbar) * 4);
  }
}
.rail__list::-webkit-scrollbar {
  width: 0;
  height: 0;
}
.rail__list[data-mode="expanded"][data-expanded="1"] {
  width: max-content;
  max-width: 100%;
  gap: var(--aimd-space-1);
  padding: var(--aimd-space-2);
  background: var(--aimd-bg-surface);
  border-radius: var(--aimd-radius-xl);
  box-shadow: var(--aimd-shadow-sm);
}
.rail__item {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  flex: none;
  height: var(--aimd-space-5);
  border-radius: var(--aimd-radius-full);
  padding-inline: 0;
  gap: var(--aimd-space-2);
  color: var(--aimd-text-secondary);
}
.rail__item::before {
  content: "";
  order: 3;
  flex: 0 0 auto;
  display: block;
  width: var(--aimd-space-5);
  height: calc(var(--aimd-space-1) / 2);
  border-radius: var(--aimd-radius-full);
  background: color-mix(in srgb, var(--aimd-text-tertiary) 28%, transparent);
  transform: scaleX(0.6) scaleY(1);
  transform-origin: right center;
  transition: transform calc(var(--aimd-duration-fast) * 0.8) var(--aimd-ease-out),
              background var(--aimd-duration-fast) var(--aimd-ease-in-out),
              box-shadow var(--aimd-duration-fast) var(--aimd-ease-in-out);
}
.rail__index,
.rail__label {
  display: block;
  min-width: 0;
  max-width: 0;
  overflow: hidden;
  opacity: 0;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: var(--aimd-font-size-sm);
  line-height: 1.25;
}
.rail__index {
  order: 1;
  flex: 0 0 auto;
  color: var(--aimd-text-tertiary);
  font-variant-numeric: tabular-nums;
  font-weight: var(--aimd-font-medium);
}
.rail__label {
  order: 2;
}
.rail__item[data-proximity="0"]::before {
  transform: scaleX(1) scaleY(1);
  background: var(--aimd-text-accent);
  box-shadow: var(--aimd-shadow-interactive-halo);
}
.rail__item[data-bookmarked="1"][data-proximity="0"]::before {
  background: var(--aimd-bookmark-marker-gradient);
  box-shadow: var(--aimd-shadow-bookmark-marker-strong);
}
.rail__item[data-proximity="1"]::before {
  transform: scaleX(0.8) scaleY(1);
  background: color-mix(in srgb, var(--aimd-text-accent) 48%, var(--aimd-border-subtle));
}
.rail__item[data-proximity="2"]::before {
  transform: scaleX(0.7) scaleY(1);
  background: color-mix(in srgb, var(--aimd-text-accent) 30%, var(--aimd-border-subtle));
}
.rail__item[data-proximity="3"]::before {
  transform: scaleX(0.6) scaleY(1);
  background: color-mix(in srgb, var(--aimd-text-accent) 18%, var(--aimd-border-subtle));
}
.rail__item[data-active="1"]::before {
  transform: scaleX(1) scaleY(1);
  background: var(--aimd-text-accent);
  box-shadow: var(--aimd-shadow-interactive-halo);
}
.rail__item[data-active="1"][data-proximity="0"]::before {
  transform: scaleX(1) scaleY(1);
}
.rail__item[data-bookmarked="1"]::before {
  background: var(--aimd-bookmark-marker-gradient);
  box-shadow: var(--aimd-shadow-bookmark-marker);
}
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr) 26px;
  min-height: var(--aimd-size-control-compact);
  height: auto;
  padding-inline: var(--aimd-space-2);
  border-radius: var(--aimd-radius-md);
  color: var(--aimd-text-secondary);
}
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item::before {
  grid-column: 3;
  justify-self: end;
  width: var(--aimd-space-5);
  transform: scaleX(0.6) scaleY(1);
}
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item[data-active="1"]::before,
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item[data-hovered="1"]::before,
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item:focus-visible::before {
  transform: scaleX(1) scaleY(1);
  background: var(--aimd-text-accent);
}
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item[data-bookmarked="1"]::before,
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item[data-bookmarked="1"][data-active="1"]::before,
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item[data-bookmarked="1"][data-hovered="1"]::before,
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item[data-bookmarked="1"]:focus-visible::before {
  background: var(--aimd-bookmark-marker-gradient);
  box-shadow: var(--aimd-shadow-bookmark-marker);
}
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__label {
  grid-column: 2;
  inline-size: 15em;
  max-inline-size: 100%;
  opacity: 1;
}
.rail__list[data-mode="expanded"][data-expanded="1"][data-prompt-label-mode="headTail"] .rail__label {
  inline-size: 30em;
  opacity: 1;
}
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__index {
  grid-column: 1;
  max-width: none;
  opacity: 1;
}
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item[data-hovered="1"],
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item:focus-visible {
  background: var(--aimd-interactive-hover);
  color: var(--aimd-text-primary);
}
.rail__list[data-mode="expanded"][data-expanded="1"] .rail__item[data-active="1"] {
  background: var(--aimd-interactive-selected);
  color: var(--aimd-text-accent);
  font-weight: var(--aimd-font-semibold);
}
.rail__item:focus-visible {
  outline: 2px solid var(--aimd-focus-ring);
  outline-offset: -2px;
}
.rail__list[data-grouped="1"] .rail__item::before {
  width: calc(var(--aimd-space-1) * 1.5);
  height: calc(var(--aimd-space-1) * 1.5);
  margin-inline-end: var(--aimd-space-1);
  transform: none;
}
.rail__group {
  all: unset;
  box-sizing: border-box;
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  min-height: calc(var(--aimd-space-5) * 1.15);
  cursor: pointer;
  border-radius: var(--aimd-radius-md);
}
.rail__group::after {
  content: "";
  display: block;
  flex: 0 0 auto;
  width: calc(var(--aimd-space-1) * 1.5);
  height: var(--aimd-space-4);
  margin-inline-end: var(--aimd-space-1);
  border-radius: var(--aimd-radius-full);
  background: var(--aimd-text-tertiary);
}
.rail__group[data-active="1"]::after,
.rail__group[aria-expanded="true"]::after,
.rail__group:focus-visible::after {
  background: var(--aimd-text-accent);
}
.rail__group:focus-visible {
  outline: 2px solid var(--aimd-focus-ring);
  outline-offset: -2px;
}
@supports not (background: color-mix(in srgb, white 10%, transparent)) {
  .rail__item::before {
    background: var(--aimd-border-default);
  }
  .rail__item[data-active="1"]::before,
  .rail__item[data-proximity="0"]::before,
  .rail__item:focus-visible::before {
    background: var(--aimd-interactive-primary);
  }
  .rail__item[data-bookmarked="1"]::before,
  .rail__item[data-bookmarked="1"][data-proximity="0"]::before,
  .rail__item[data-bookmarked="1"]:focus-visible::before {
    background: var(--aimd-interactive-primary);
  }
}
@media (prefers-reduced-motion: reduce) {
  .rail__list,
  .rail__item::before {
    transition: none;
  }
}
@media (max-width: 720px) {
  .rail__list[data-mode="expanded"][data-expanded="1"] .rail__label,
  .rail__list[data-mode="expanded"][data-expanded="1"][data-prompt-label-mode="headTail"] .rail__label {
    inline-size: 12em;
  }
}
@media (max-width: 560px) {
  :host(:not([data-grouped="1"])) { display: none; }
}
`;
    }
}
