/**
 * Consent Mode v2 (spec §8). Defaults: granted, except in the EEA, the UK and
 * Switzerland, where everything is denied until the visitor chooses. A saved
 * choice, and the browser's Global Privacy Control signal, override the defaults.
 */

/** EEA + UK + CH (ISO 3166-1 alpha-2), as gtag region codes. */
export const CONSENT_REGIONS = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IS", "IE", "IT", "LV", "LI", "LT", "LU", "MT", "NL", "NO", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "GB", "CH"];

export const CONSENT_KEY = "consent-v1";
export const GEO_COOKIE = "geo";

export type ConsentChoice = { analytics: boolean; ads: boolean };

export const trackingConfigured = () => Boolean(process.env.NEXT_PUBLIC_GA_ID) || adsConfigured();
export const adsConfigured = () => process.env.NEXT_PUBLIC_ADS_ENABLED === "true" && Boolean(process.env.NEXT_PUBLIC_ADSENSE_CLIENT);

export function consentState(c: ConsentChoice) {
  const g = (b: boolean) => (b ? "granted" : "denied");
  return { analytics_storage: g(c.analytics), ad_storage: g(c.ads), ad_user_data: g(c.ads), ad_personalization: g(c.ads) };
}

/** Runs before any Google tag loads (inline in <head>). */
export const consentInitScript = `(function(){window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}window.gtag=gtag;
var all={analytics_storage:'granted',ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted'};
var none={analytics_storage:'denied',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',wait_for_update:500};
gtag('consent','default',all);
gtag('consent','default',Object.assign({region:${JSON.stringify(CONSENT_REGIONS)}},none));
gtag('set','ads_data_redaction',true);gtag('set','url_passthrough',false);
try{var s=JSON.parse(localStorage.getItem('${CONSENT_KEY}')||'null');
if(s){var g=function(b){return b?'granted':'denied'};gtag('consent','update',{analytics_storage:g(s.analytics),ad_storage:g(s.ads),ad_user_data:g(s.ads),ad_personalization:g(s.ads)});}
else if(navigator.globalPrivacyControl){gtag('consent','update',{ad_user_data:'denied',ad_personalization:'denied'});}}catch(e){}})();`;
