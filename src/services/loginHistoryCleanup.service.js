import { deleteOldAdminLoginHistory } from '../models/adminLoginHistory.model.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export const startLoginHistoryCleanupJob = (
    retentionDays = Number(process.env.LOGIN_HISTORY_RETENTION_DAYS) || 30,
    intervalMs = ONE_DAY_MS
) => {
    const runCleanup = async () => {
        try {
            const deletedCount = await deleteOldAdminLoginHistory(retentionDays);
            if (deletedCount > 0) {
                console.log(
                    `🧹 Login history cleanup: removed ${deletedCount} record(s) older than ${retentionDays} days.`
                );
            }
        } catch (error) {
            console.error('❌ Login history cleanup job failed:', error.message);
        }
    };

    runCleanup();
    const timer = setInterval(runCleanup, intervalMs);
    if (typeof timer.unref === 'function') {
        timer.unref();
    }
    return timer;
};
