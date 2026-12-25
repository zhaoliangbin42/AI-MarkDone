class SerialQueue {
    private running?: Promise<void>;
    private changingAccount = false;

    get busy(): boolean { return this.changingAccount || !!this.running; }

    /** A pending upload must finish writing its receipt before sign-out clears the account. */
    async changeAccount<T>(task: () => Promise<T>): Promise<T> {
        if (this.changingAccount) throw new Error('Cloud backup task is already running');
        this.changingAccount = true;
        try {
            await this.running;
            return await task();
        } finally {
            this.changingAccount = false;
        }
    }

    async run<T>(task: () => Promise<T>): Promise<T> {
        if (this.busy) {
            throw new Error('Cloud backup task is already running');
        }
        let finish!: () => void;
        this.running = new Promise(resolve => { finish = resolve; });
        try {
            return await task();
        } finally {
            this.running = undefined;
            finish();
        }
    }
}

export const cloudBackupQueue = new SerialQueue();
