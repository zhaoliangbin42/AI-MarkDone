import {
    MAPPAMORY_APP_STORE_URL,
    MAPPAMORY_WEBSITE_URL,
} from '../../../../../../config/extension/productLinks';
import { externalLinkIcon } from '../../../../../assets/icons';
import { t } from '../../../components/i18n';

export type MappamoryTabViewActions = {
    getAssetUrl: (assetPath: string) => string;
};

type MappamoryFeature = {
    title: string;
    description: string;
};

function createExternalLink(params: {
    href: string;
    label: string;
    variant: 'primary' | 'secondary';
}): HTMLAnchorElement {
    const link = document.createElement('a');
    link.className = `mappamory-cta mappamory-cta--${params.variant}`;
    link.href = params.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';

    const label = document.createElement('span');
    label.textContent = params.label;

    const icon = document.createElement('span');
    icon.className = 'mappamory-cta__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = externalLinkIcon;
    link.append(label, icon);
    return link;
}

function createFeatureRow(feature: MappamoryFeature, index: number): HTMLElement {
    const row = document.createElement('article');
    row.className = 'mappamory-feature';

    const number = document.createElement('span');
    number.className = 'mappamory-feature__number';
    number.textContent = String(index + 1).padStart(2, '0');

    const content = document.createElement('div');
    content.className = 'mappamory-feature__content';

    const title = document.createElement('h4');
    title.className = 'mappamory-feature__title';
    title.textContent = feature.title;

    const description = document.createElement('p');
    description.className = 'mappamory-feature__description';
    description.textContent = feature.description;

    content.append(title, description);
    row.append(number, content);
    return row;
}

export class MappamoryTabView {
    private readonly root: HTMLElement;

    constructor(params: { actions: MappamoryTabViewActions }) {
        this.root = document.createElement('div');
        this.root.className = 'aimd-info-tab aimd-mappamory';
        this.render(params.actions);
    }

    getElement(): HTMLElement {
        return this.root;
    }

    private render(actions: MappamoryTabViewActions): void {
        const shell = document.createElement('div');
        shell.className = 'info-shell mappamory-shell';

        const hero = document.createElement('section');
        hero.className = 'info-hero info-hero--mappamory';

        const eyebrow = document.createElement('div');
        eyebrow.className = 'info-eyebrow';
        eyebrow.textContent = t('mappamoryHeroEyebrow');

        const title = document.createElement('h3');
        title.className = 'info-hero__title';
        title.textContent = t('mappamoryHeroTitle');

        const description = document.createElement('p');
        description.className = 'info-hero__body';
        description.textContent = t('mappamoryHeroDesc');

        const actionsRow = document.createElement('div');
        actionsRow.className = 'mappamory-actions';
        actionsRow.append(
            createExternalLink({
                href: MAPPAMORY_APP_STORE_URL,
                label: t('mappamoryAppStoreButton'),
                variant: 'primary',
            }),
            createExternalLink({
                href: MAPPAMORY_WEBSITE_URL,
                label: t('mappamoryWebsiteButton'),
                variant: 'secondary',
            }),
        );
        hero.append(eyebrow, title, description, actionsRow);

        const poster = document.createElement('figure');
        poster.className = 'mappamory-poster';

        const posterImage = document.createElement('img');
        posterImage.className = 'mappamory-poster__image';
        posterImage.src = actions.getAssetUrl('icons/mappamory-promo-poster.png');
        posterImage.alt = t('mappamoryPosterAlt');
        posterImage.loading = 'eager';
        posterImage.decoding = 'async';
        poster.appendChild(posterImage);

        const story = document.createElement('section');
        story.className = 'mappamory-story';

        const storyHeader = document.createElement('div');
        storyHeader.className = 'mappamory-section-head';

        const storyEyebrow = document.createElement('div');
        storyEyebrow.className = 'mappamory-section-head__eyebrow';
        storyEyebrow.textContent = t('mappamoryStoryEyebrow');

        const storyTitle = document.createElement('h4');
        storyTitle.className = 'mappamory-section-head__title';
        storyTitle.textContent = t('mappamoryStoryTitle');

        const storyDescription = document.createElement('p');
        storyDescription.className = 'mappamory-section-head__description';
        storyDescription.textContent = t('mappamoryStoryDesc');
        storyHeader.append(storyEyebrow, storyTitle, storyDescription);

        const features: MappamoryFeature[] = [
            {
                title: t('mappamoryFeatureMapTitle'),
                description: t('mappamoryFeatureMapDesc'),
            },
            {
                title: t('mappamoryFeaturePeopleTitle'),
                description: t('mappamoryFeaturePeopleDesc'),
            },
            {
                title: t('mappamoryFeatureLocalTitle'),
                description: t('mappamoryFeatureLocalDesc'),
            },
        ];

        const featureList = document.createElement('div');
        featureList.className = 'mappamory-feature-list';
        features.forEach((feature, index) => featureList.appendChild(createFeatureRow(feature, index)));
        story.append(storyHeader, featureList);

        const proof = document.createElement('section');
        proof.className = 'mappamory-proof';

        const proofContent = document.createElement('div');
        proofContent.className = 'mappamory-proof__content';

        const proofEyebrow = document.createElement('div');
        proofEyebrow.className = 'mappamory-section-head__eyebrow';
        proofEyebrow.textContent = t('mappamoryProofEyebrow');

        const proofTitle = document.createElement('h4');
        proofTitle.className = 'mappamory-proof__title';
        proofTitle.textContent = t('mappamoryProofTitle');

        const proofDescription = document.createElement('p');
        proofDescription.className = 'mappamory-proof__description';
        proofDescription.textContent = t('mappamoryProofDesc');

        const privacy = document.createElement('div');
        privacy.className = 'mappamory-privacy';

        const privacyTitle = document.createElement('strong');
        privacyTitle.className = 'mappamory-privacy__title';
        privacyTitle.textContent = t('mappamoryPrivacyTitle');

        const privacyDescription = document.createElement('p');
        privacyDescription.className = 'mappamory-privacy__description';
        privacyDescription.textContent = t('mappamoryPrivacyDesc');
        privacy.append(privacyTitle, privacyDescription);
        proofContent.append(proofEyebrow, proofTitle, proofDescription, privacy);

        const proofMedia = document.createElement('figure');
        proofMedia.className = 'mappamory-proof__media';

        const proofImage = document.createElement('img');
        proofImage.className = 'mappamory-proof__image';
        proofImage.src = actions.getAssetUrl('icons/mappamory-record-map-context.png');
        proofImage.alt = t('mappamoryProofAlt');
        proofImage.loading = 'lazy';
        proofImage.decoding = 'async';
        proofMedia.appendChild(proofImage);

        proof.append(proofContent, proofMedia);
        shell.append(hero, poster, story, proof);
        this.root.replaceChildren(shell);
    }
}
