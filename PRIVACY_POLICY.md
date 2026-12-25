# Privacy Policy

**Last Updated: December 12, 2026**

## Data Collection

AI-MarkDone does **not collect or transmit extension data to our own servers**.

## What We Don't Collect

- ❌ No personal information
- ❌ No browsing history
- ❌ No usage analytics
- ❌ No tracking or cookies

## How It Works

Most processing happens **locally in your browser**:
- Content parsing occurs on your device
- We do not operate any backend service and do not receive your data

## Local Storage

AI-MarkDone stores some data **locally in your browser** to provide features:
- Preferences, prompts and drafts use browser extension storage.
- The Library can store conversation addresses, saved messages and responses, highlights, annotations, folder names and organization details.

You can delete stored data at any time by clearing the extension's site data / extension storage, or by removing the extension.

## Browser Sync (Optional)

Some preferences may be stored using the browser's **sync storage** (if supported and enabled in your browser/account), which may sync those preferences across your devices. This is provided by the browser vendor's sync service.

## Google Drive Backup (Optional)

If you connect Google Drive under Settings → Data & backup, the extension can send Library backups directly to your Google account. AI-MarkDone has no backup server. The extension requests Google's `drive.file` scope.

- Backup files are readable JSON in `AI-MarkDone/Backups/bookmarks`. They include saved bookmarks and their content, highlights, saved annotations and folders. They exclude prompts, settings, drafts and credentials. Keep the folder private.
- You choose when to back up or restore. Each backup creates a separate file in Drive. Changes and deletions do not automatically propagate between browsers.
- The extension may cache a short-lived access token, expiration details, email address, display name and profile image URL in local extension storage. The browser may also cache authorization. The extension does not save a refresh token or your Google password.
- The extension keeps local connection and last-backup details. Earlier development builds may have left file IDs, checksums, timestamps and a hashed account identifier in local storage. These records are not used to schedule uploads.
- Disconnecting clears connection details on success and attempts to revoke Google access. Neither disconnecting nor removing the extension deletes files in Drive. You can manage those files in Drive or in backup settings.

## Permissions Used

- **storage**: Save preferences and local records
- **clipboardWrite**: Copy content when you click copy buttons
- **host permissions**: Inject UI on supported websites (ChatGPT, Gemini, Claude, DeepSeek)
- **identity / Google API host permissions**: Connect your Google account and transfer Library backups in Chrome and Firefox

## Your Privacy

- ✅ Complete privacy - we see nothing
- ✅ Works offline for core features after installation
- ✅ Open source - code is auditable
- ✅ No AI-MarkDone backend service

---

**In short: We don't have a server. Your data stays in your browser storage, and optional Google Drive backups go directly to the Google Drive account you connect.**
