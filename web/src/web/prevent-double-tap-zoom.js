const interactiveSelector = 'button,a,input,select,textarea,summary,[contenteditable="true"]';

export function bindDoubleTapZoomGuard(element, { enabled = () => true, maxDelay = 300, maxDistance = 30 } = {}) {
    let lastTap = null;
    const reset = () => { lastTap = null; };
    const interactive = target => Boolean(target?.closest?.(interactiveSelector));

    // Safari can still double-tap zoom inside a WKWebView even when touch-action
    // is set. Suppressing the second touchstart is the reliable fallback.
    element.addEventListener('touchstart', event => {
        if (!enabled() || event.touches.length !== 1 || interactive(event.target)) { reset(); return; }
        const touch = event.touches[0];
        const now = performance.now();
        if (lastTap && now - lastTap.time <= maxDelay && Math.hypot(touch.clientX - lastTap.x, touch.clientY - lastTap.y) <= maxDistance) {
            if (event.cancelable) event.preventDefault();
            reset();
            return;
        }
        lastTap = { time: now, x: touch.clientX, y: touch.clientY };
    }, { passive: false, capture: true });

    element.addEventListener('touchmove', event => {
        if (!lastTap) return;
        const touch = event.touches[0];
        if (!touch || Math.hypot(touch.clientX - lastTap.x, touch.clientY - lastTap.y) > maxDistance) reset();
    }, { passive: true, capture: true });

    element.addEventListener('touchcancel', reset, { passive: true, capture: true });
    element.addEventListener('touchend', event => { if (event.touches.length) reset(); }, { passive: true, capture: true });
    element.addEventListener('dblclick', event => {
        if (!enabled() || interactive(event.target)) return;
        event.preventDefault();
    }, { capture: true });

    return { reset };
}
