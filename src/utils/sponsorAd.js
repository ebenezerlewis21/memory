import { NativeModules, Platform } from 'react-native';

export function showSponsorInterstitial(onComplete) {
  if (!NativeModules.RNGoogleMobileAdsModule) {
    onComplete();
    return;
  }

  let finished = false;
  let timeoutId;
  const unsubscribe = [];

  const finish = () => {
    if (finished) return;
    finished = true;
    if (timeoutId) clearTimeout(timeoutId);
    unsubscribe.forEach((removeListener) => removeListener());
    onComplete();
  };

  timeoutId = setTimeout(finish, 8000);

  const loadAndShowAd = async () => {
    try {
      const adsModule = require('react-native-google-mobile-ads');
      const { AdEventType, InterstitialAd, TestIds } = adsModule;
      const mobileAds = adsModule.default ?? adsModule.MobileAds;
      if (!InterstitialAd || !AdEventType || !mobileAds) {
        finish();
        return;
      }

      await mobileAds().initialize();
      if (finished) return;

      const configuredUnitId = Platform.OS === 'android'
        ? process.env.EXPO_PUBLIC_GOOGLE_ADMOB_ANDROID_INTERSTITIAL_UNIT_ID?.trim()
        : process.env.EXPO_PUBLIC_GOOGLE_ADMOB_IOS_INTERSTITIAL_UNIT_ID?.trim();
      const ad = InterstitialAd.createForAdRequest(
        configuredUnitId || TestIds.INTERSTITIAL,
        { requestNonPersonalizedAdsOnly: true }
      );

      unsubscribe.push(
        ad.addAdEventListener(AdEventType.LOADED, () => {
          if (timeoutId) clearTimeout(timeoutId);
          timeoutId = null;
          Promise.resolve(ad.show()).catch(finish);
          timeoutId = setTimeout(finish, 90000);
        }),
        ad.addAdEventListener(AdEventType.CLOSED, finish),
        ad.addAdEventListener(AdEventType.ERROR, finish)
      );
      ad.load();
    } catch (_) {
      finish();
    }
  };

  loadAndShowAd();
}
