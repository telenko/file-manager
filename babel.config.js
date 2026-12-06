module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    [
      'module:react-native-dotenv',
      {
        moduleName: '@env',
        path: '.env',
        allowlist: [
          'APP_SHARED_SECRET',
          'MODEL_DOWNLOAD_URL',
          'USE_MODEL_FOLDER',
        ],
        allowUndefined: true,
      },
    ],
    'react-native-reanimated/plugin',
  ],
};
