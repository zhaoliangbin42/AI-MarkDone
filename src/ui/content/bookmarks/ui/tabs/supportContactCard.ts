import { copyIcon, externalLinkIcon } from '../../../../../assets/icons';
import { copyTextToClipboard } from '../../../../../drivers/content/clipboard/clipboard';
import { t } from '../../../components/i18n';
import { browserInfo } from '../../../../../drivers/shared/browser';

const SUPPORT_EMAIL = 'zhaoliangbin42@gmail.com';

export function createSupportContactCard(): HTMLElement {
    const card = document.createElement('section');
    card.className = 'support-contact-card';

    const content = document.createElement('div');
    content.className = 'support-contact-card__content';

    const title = document.createElement('div');
    title.className = 'support-contact-card__title';
    title.textContent = t('supportContactTitle');

    const copy = document.createElement('p');
    copy.className = 'support-contact-card__copy';
    copy.textContent = t('supportContactDesc');

    const email = document.createElement('div');
    email.className = 'support-contact-card__email';
    email.textContent = SUPPORT_EMAIL;

    content.append(title, copy, email);

    const actions = document.createElement('div');
    actions.className = 'support-contact-card__actions';

    const emailLink = document.createElement('a');
    emailLink.className = 'support-contact-card__button support-contact-card__button--email';
    const target = browserInfo.target;
    const browserName = target === 'chrome' ? 'Chrome' : target === 'firefox' ? 'Firefox' : '';
    const subject = browserName ? `AI-MarkDone | ${browserName} Feedback` : 'AI-MarkDone Feedback';
    emailLink.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;
    emailLink.textContent = t('supportContactEmail');
    emailLink.insertAdjacentHTML('afterbegin', `<span class="support-contact-card__button-icon" aria-hidden="true">${externalLinkIcon}</span>`);

    const copyButton = document.createElement('button');
    copyButton.className = 'support-contact-card__button support-contact-card__button--copy';
    copyButton.type = 'button';
    copyButton.dataset.action = 'copy-support-email';
    copyButton.textContent = t('supportContactCopyEmail');
    copyButton.insertAdjacentHTML('afterbegin', `<span class="support-contact-card__button-icon" aria-hidden="true">${copyIcon}</span>`);
    copyButton.addEventListener('click', () => void copySupportEmail(copyButton));

    actions.append(emailLink, copyButton);
    card.append(content, actions);
    return card;
}

async function copySupportEmail(button: HTMLButtonElement): Promise<void> {
    const ok = await copyTextToClipboard(SUPPORT_EMAIL);
    const label = ok ? t('btnCopied') : t('clipboardWriteFailed');
    const original = t('supportContactCopyEmail');
    const icon = button.querySelector('.support-contact-card__button-icon')?.outerHTML ?? '';
    button.innerHTML = `${icon}${label}`;
    window.setTimeout(() => {
        button.innerHTML = `${icon}${original}`;
    }, 1400);
}
