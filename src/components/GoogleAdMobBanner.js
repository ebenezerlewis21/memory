import React, { useEffect, useRef, useState } from 'react';
import { NativeModules, Platform, StyleSheet, Text, View } from 'react-native';

let adsModule = null;
if (NativeModules.RNGoogleMobileAdsModule) {
  try {
    adsModule = require('react-native-google-mobile-ads');
  } catch (_) {
    adsModule = null;
  }
}

function resolveBannerUnitId(module) {
  if (Platform.OS === 'android') {
    return process.env.EXPO_PUBLIC_GOOGLE_ADMOB_ANDROID_BANNER_UNIT_ID?.trim()
      || module.TestIds.ADAPTIVE_BANNER;
  }

  if (Platform.OS === 'ios') {
    return process.env.EXPO_PUBLIC_GOOGLE_ADMOB_IOS_BANNER_UNIT_ID?.trim()
      || module.TestIds.ADAPTIVE_BANNER;
  }

  return module.TestIds.ADAPTIVE_BANNER;
}

export default function GoogleAdMobBanner() {
  const bannerRef = useRef(null);
  const [status, setStatus] = useState('initializing');

  useEffect(() => {
    if (!adsModule) {
      setStatus('native ads module unavailable');
      return undefined;
    }

    const mobileAds = adsModule.default ?? adsModule.MobileAds;
    if (!mobileAds) {
      setStatus('MobileAds entry point missing');
      return undefined;
    }

    let cancelled = false;
    mobileAds()
      .initialize()
      .then(() => {
        if (!cancelled) {
          setStatus('loading ad');
          bannerRef.current?.load?.();
        }
      })
      .catch((error) => {
        console.warn('[admob] failed to initialize Google Mobile Ads', error);
        if (!cancelled) setStatus('initialization failed');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!adsModule) {
    return __DEV__ ? (
      <View style={styles.debugBox}>
        <Text style={styles.debugText}>[AdMob] {status}</Text>
      </View>
    ) : null;
  }

  const { BannerAd, BannerAdSize } = adsModule;

  return (
    <View style={styles.bannerContainer}>
      <BannerAd
        ref={bannerRef}
        unitId={resolveBannerUnitId(adsModule)}
        size={BannerAdSize.LARGE_ANCHORED_ADAPTIVE_BANNER}
        onAdLoaded={() => setStatus('loaded')}
        onAdFailedToLoad={(error) => {
          console.warn('[admob] banner failed to load', error);
          setStatus('ad failed to load');
        }}
      />
      {__DEV__ && status !== 'loaded' ? (
        <View style={styles.debugBox}>
          <Text style={styles.debugText}>[AdMob] {status}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bannerContainer: {
    width: '100%',
    alignItems: 'center',
  },
  debugBox: {
    width: '100%',
    maxWidth: 460,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(255, 80, 80, 0.12)',
    borderRadius: 8,
  },
  debugText: {
    color: '#ff9f9f',
    fontSize: 11,
    textAlign: 'center',
  },
});
