import type { ConversationTurnV1 } from '../../../contracts/conversationContent';
import type { ConversationTargetV1 } from '../../../contracts/conversationMaterialization';
import type { ConversationSurfaceFrameV1 } from '../../../contracts/conversationSurface';

export type ChatGptToolbarFrameEntry = Readonly<{
    target: ConversationTargetV1;
    turn: ConversationTurnV1 | null;
    turnKey: string | null;
}>;

/**
 * A per-frame consumer index. It accelerates toolbar lookups without taking
 * ownership of canonical conversation state or changing the Surface contract.
 */
export class ChatGptToolbarFrameIndex {
    private byMessage = new WeakMap<HTMLElement, ChatGptToolbarFrameEntry>();
    private token: string | null = null;

    setFrame(frame: ConversationSurfaceFrameV1): void {
        this.byMessage = new WeakMap<HTMLElement, ChatGptToolbarFrameEntry>();
        this.token = frame.frameToken;
        for (const entry of frame.obtainedTurns) {
            const message = entry.materialization?.messageElement;
            if (!message) continue;
            this.byMessage.set(message, {
                target: entry.target,
                turn: entry.turn,
                turnKey: `${entry.turn.key}:${frame.contentToken ?? ''}`,
            });
        }
        for (const entry of frame.pendingSurfaces) {
            const message = entry.materialization.messageElement;
            if (!this.byMessage.has(message)) this.byMessage.set(message, { target: entry.target, turn: null, turnKey: null });
        }
    }

    read(message: HTMLElement): ChatGptToolbarFrameEntry | null {
        return this.byMessage.get(message) ?? null;
    }

    getFrameToken(): string | null {
        return this.token;
    }

    clear(): void {
        this.byMessage = new WeakMap<HTMLElement, ChatGptToolbarFrameEntry>();
        this.token = null;
    }
}
