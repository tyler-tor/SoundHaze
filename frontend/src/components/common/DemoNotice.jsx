import { useState } from 'react';
import { HiInformationCircle, HiX } from 'react-icons/hi';

// Shown only while logged in as the shared demo account (user.isDemo from the
// API). Everyone who clicks "Demo login" uses the same account, and its data
// is restored to the seed data every night, so visitors should know that
// their changes will not last.
// Dismissing it is remembered for this browser tab session (sessionStorage):
// it comes back in a new session but does not reappear on every page.
export const DEMO_NOTICE_KEY = 'soundhaze.demoNoticeDismissed';

const wasDismissed = () => {
    try {
        return sessionStorage.getItem(DEMO_NOTICE_KEY) === '1';
    } catch {
        return false; // storage blocked (private mode etc.): just show it
    }
};

const DemoNotice = () => {
    const [hidden, setHidden] = useState(wasDismissed);
    if (hidden) return null;

    const dismiss = () => {
        try {
            sessionStorage.setItem(DEMO_NOTICE_KEY, '1');
        } catch {
            /* not remembered, but still hidden for now */
        }
        setHidden(true);
        // The button disappears with the banner; keep keyboard focus somewhere useful.
        document.getElementById('main')?.focus({ preventScroll: true });
    };

    return (
        <aside className="demo-notice" aria-label="Demo account notice">
            <div className="demo-notice-inner" role="status">
                <HiInformationCircle className="demo-notice-icon" aria-hidden="true" />
                <p>
                    You're using the demo account. Demo data resets nightly, so changes you make here
                    will be cleared.
                </p>
                <button type="button" className="demo-notice-close" onClick={dismiss}
                    aria-label="Dismiss demo account notice">
                    <HiX aria-hidden="true" />
                </button>
            </div>
        </aside>
    );
};

export default DemoNotice;
