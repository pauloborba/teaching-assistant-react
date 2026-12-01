import { RefObject, useLayoutEffect } from 'react';

// Only controls and explicitly focusable regions used by the report.
const tabStops = (dialog: HTMLElement): HTMLElement[] =>
    Array.from(dialog.querySelectorAll<HTMLElement>('button, select, input, a[href], [tabindex]'))
        .filter(element => element.tabIndex >= 0 && !element.matches(':disabled') &&
            !element.closest('[hidden], [inert], [aria-hidden="true"]'));

/** Keeps keyboard focus inside the report and restores the page on close. */
export const useReportDialog = (
    dialogRef: RefObject<HTMLDivElement>,
    closeRef: RefObject<HTMLButtonElement>,
    onClose: () => void
): void => {
    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        const closeButton = closeRef.current;
        if (!dialog || !closeButton) return;

        const previousFocus = document.activeElement;
        const previousOverflow = document.body.style.overflow;
        const blocked: Element[] = [];

        // Make the background inert without hiding an ancestor of the dialog.
        // Preserve any inert attributes that were already present.
        let branch: Element = dialog;
        while (branch.parentElement) {
            const parent: HTMLElement = branch.parentElement;

            for (const sibling of Array.from(parent.children)) {
                if (sibling !== branch && !sibling.hasAttribute('inert')) {
                    sibling.setAttribute('inert', '');
                    blocked.push(sibling);
                }
            }

            if (parent === document.body) break;
            branch = parent;
        }
        
        document.body.style.overflow = 'hidden';
        closeButton.focus();

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            } else if (event.key === 'Tab') {
                // Read the current controls: loading, filters and views change the DOM.
                const stops = tabStops(dialog);
                const first = stops[0] || closeButton;
                const last = stops[stops.length - 1] || closeButton;
                const active = document.activeElement;
                if (!stops.some(stop => stop === active)) {
                    event.preventDefault();
                    (event.shiftKey ? last : first).focus();
                } else if (event.shiftKey && active === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && active === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        };

        const handleFocusIn = (event: FocusEvent) => {
            if (event.target instanceof Node && !dialog.contains(event.target)) {
                closeButton.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('focusin', handleFocusIn);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('focusin', handleFocusIn);
            blocked.forEach(element => element.removeAttribute('inert'));
            document.body.style.overflow = previousOverflow;
            if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
                previousFocus.focus();
            }
        };
    }, [dialogRef, closeRef, onClose]);
};
