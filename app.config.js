const appJson = require('./app.json');

module.exports = ({ config }) => {
  const expo = appJson.expo;
  const androidAppId = process.env.EXPO_PUBLIC_GOOGLE_ADMOB_ANDROID_APP_ID;
  const iosAppId = process.env.EXPO_PUBLIC_GOOGLE_ADMOB_IOS_APP_ID;

  return {
    ...config,
    expo: {
      ...expo,
      plugins: expo.plugins.map((plugin) => {
        if (Array.isArray(plugin) && plugin[0] === 'react-native-google-mobile-ads') {
          return [plugin[0], {
            androidAppId,
            iosAppId,
          }];
        }
        return plugin;
      }),
    },
  };
};
