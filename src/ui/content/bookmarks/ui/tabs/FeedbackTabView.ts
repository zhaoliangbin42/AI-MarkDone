import { createSupportContactCard } from './supportContactCard';
import { createWebsiteCard } from './websiteCard';
import { t } from '../../../components/i18n';

export type FeedbackTabViewActions = {
    getAssetUrl: (assetPath: string) => string;
};

function createCommunityGroupCard(actions: FeedbackTabViewActions): HTMLElement {
    const section = document.createElement('section');
    section.className = 'community-card';
    const grid = document.createElement('div');
    grid.className = 'community-group-grid';

    const card = document.createElement('div');
    card.className = 'community-group-card';
    const title = document.createElement('h3');
    title.className = 'community-card__title';
    title.textContent = t('communityQQTitle');
    const meta = document.createElement('span');
    meta.className = 'community-group-card__meta';
    meta.textContent = t('communityQQMeta');
    const hint = document.createElement('p');
    hint.className = 'community-group-card__hint';
    hint.textContent = t('communityQQHint');
    const privacy = document.createElement('p');
    privacy.className = 'community-card__privacy-note';
    privacy.textContent = t('communityPrivacyNote');
    card.append(title, meta, hint, privacy);

    const imageFrame = document.createElement('div');
    imageFrame.className = 'community-group-card__image-frame';
    const image = document.createElement('img');
    image.className = 'community-group-card__image';
    image.src = actions.getAssetUrl('icons/qq-group-invite.png');
    image.alt = t('communityQQAlt');
    image.loading = 'lazy';
    image.decoding = 'async';
    imageFrame.append(image);
    grid.append(card, imageFrame);
    section.append(grid);
    return section;
}

export class FeedbackTabView {
    private root: HTMLElement;

    constructor(params: { actions: FeedbackTabViewActions }) {
        this.root = document.createElement('div');
        this.root.className = 'aimd-info-tab aimd-feedback';
        this.render(params.actions);
    }

    getElement(): HTMLElement {
        return this.root;
    }

    private render(actions: FeedbackTabViewActions): void {
        const shell = document.createElement('div');
        shell.className = 'info-shell feedback-shell';

        const title = document.createElement('h2');
        title.className = 'info-hero__title';
        title.textContent = t('tabFeedback');
        shell.append(title, createSupportContactCard(), createCommunityGroupCard(actions), createWebsiteCard());
        this.root.replaceChildren(shell);
    }
}
