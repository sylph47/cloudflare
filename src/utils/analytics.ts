/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Analytics tracking placeholders
// All tracking is disabled by default and requires explicit user enablement/consent.

export interface AnalyticsConsent {
  googleAnalytics: boolean;
  plausible: boolean;
  posthog: boolean;
}

const DEFAULT_CONSENT: AnalyticsConsent = {
  googleAnalytics: false,
  plausible: false,
  posthog: false,
};

let userConsent: AnalyticsConsent = { ...DEFAULT_CONSENT };

/**
 * Update the active analytics consent settings.
 */
export function setAnalyticsConsent(consent: Partial<AnalyticsConsent>) {
  userConsent = {
    ...userConsent,
    ...consent,
  };
  console.log("[Analytics] Consent settings updated:", userConsent);
}

/**
 * Track a page view event.
 * @param path The current route/path being viewed.
 */
export function trackPageView(path: string) {
  if (userConsent.googleAnalytics) {
    // Google Analytics custom pageview tracking logic
    const anyWindow = window as any;
    if (anyWindow.gtag) {
      anyWindow.gtag("config", (import.meta as any).env.VITE_GA_TRACKING_ID, {
        page_path: path,
      });
    }
    console.log(`[Google Analytics] Tracked PageView: ${path}`);
  }

  if (userConsent.plausible) {
    // Plausible custom pageview tracking
    const anyWindow = window as any;
    if (anyWindow.plausible) {
      anyWindow.plausible("pageview", { url: path });
    }
    console.log(`[Plausible] Tracked PageView: ${path}`);
  }

  if (userConsent.posthog) {
    // PostHog custom pageview tracking
    const anyWindow = window as any;
    if (anyWindow.posthog) {
      anyWindow.posthog.capture("$pageview", { current_url: path });
    }
    console.log(`[PostHog] Tracked PageView: ${path}`);
  }
}

/**
 * Track custom user events.
 * @param eventName Name of the action/event.
 * @param properties Extra metadata properties.
 */
export function trackEvent(eventName: string, properties?: Record<string, any>) {
  if (userConsent.googleAnalytics) {
    const anyWindow = window as any;
    if (anyWindow.gtag) {
      anyWindow.gtag("event", eventName, properties);
    }
    console.log(`[Google Analytics] Tracked Event: ${eventName}`, properties);
  }

  if (userConsent.plausible) {
    const anyWindow = window as any;
    if (anyWindow.plausible) {
      anyWindow.plausible(eventName, { props: properties });
    }
    console.log(`[Plausible] Tracked Event: ${eventName}`, properties);
  }

  if (userConsent.posthog) {
    const anyWindow = window as any;
    if (anyWindow.posthog) {
      anyWindow.posthog.capture(eventName, properties);
    }
    console.log(`[PostHog] Tracked Event: ${eventName}`, properties);
  }
}
