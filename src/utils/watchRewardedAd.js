import { NativeModules, Platform } from 'react-native';

export function watchRewardedAd(onReward, onFinish = () => {}) {
  if (!NativeModules.RNGoogleMobileAdsModule) {
    onFinish(false);
    return;
  }

  let finished = false;
  let rewarded = false;
  let timeoutId;
  const unsubscribe = [];

  const finish = (didReward = rewarded) => {
    if (finished) return;
    finished = true;
    if (timeoutId) clearTimeout(timeoutId);
    unsubscribe.forEach((removeListener) => removeListener());
    onFinish(didReward);
  };

  timeoutId = setTimeout(() => finish(false), 15000);

  try {
    const adsModule = require('react-native-google-mobile-ads');
    const { AdEventType, RewardedAd, RewardedAdEventType, TestIds } = adsModule;
    const mobileAds = adsModule.default ?? adsModule.MobileAds;
    if (!RewardedAd || !RewardedAdEventType || !mobileAds) {
      finish(false);
      return;
    }

    const unitId = Platform.OS === 'android'
      ? process.env.EXPO_PUBLIC_GOOGLE_ADMOB_ANDROID_REWARDED_UNIT_ID?.trim()
      : process.env.EXPO_PUBLIC_GOOGLE_ADMOB_IOS_REWARDED_UNIT_ID?.trim();

    const ad = RewardedAd.createForAdRequest(unitId || TestIds.REWARDED, {
      requestNonPersonalizedAdsOnly: true,
    });

    unsubscribe.push(
      ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
        if (timeoutId) clearTimeout(timeoutId);
        timeoutId = null;
        ad.show().catch(() => finish(false));
      }),
      ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
        rewarded = true;
        onReward();
      }),
      ad.addAdEventListener(AdEventType.CLOSED, () => finish(rewarded)),
      ad.addAdEventListener(AdEventType.ERROR, () => finish(false))
    );

    mobileAds().initialize().then(() => ad.load()).catch(() => finish(false));
  } catch (_) {
    finish(false);
  }
}
