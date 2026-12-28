/**
 * AdminLTE Accessibility Module
 * WCAG 2.1 AA Compliance Features
 */
export interface AccessibilityConfig {
    announcements: boolean;
    skipLinks: boolean;
    focusManagement: boolean;
    keyboardNavigation: boolean;
    reducedMotion: boolean;
}
export declare class AccessibilityManager {
    private static running;
    static getOrCreate(config?: Partial<AccessibilityConfig>): AccessibilityManager;
    private config;
    private liveRegion;
    private announceTimer;
    private fieldErrorAnnounced;
    private readonly signal;
    constructor(config?: Partial<AccessibilityConfig>);
    private init;
    private createLiveRegion;
    private addSkipLinks;
    private ensureSkipTargets;
    private initFocusManagement;
    private handleEscapeKey;
    private initKeyboardNavigation;
    private handleMenuNavigation;
    private respectReducedMotion;
    private initErrorAnnouncements;
    private initTableAccessibility;
    private initFormAccessibility;
    private findFieldWrapper;
    private findOwnFeedback;
    private clearFormError;
    private handleFormError;
    private announceFieldError;
    private initMenuFocusManagement;
    announce(message: string, priority?: 'polite' | 'assertive'): void;
    focusElement(selector: string): void;
    trapFocus(container: HTMLElement): void;
    addLandmarks(): void;
}
export declare const initAccessibility: (config?: Partial<AccessibilityConfig>) => AccessibilityManager;
