const { AndroidConfig, withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

const defaultRules = 'getDefaultProguardFile("proguard-android.txt")';
const optimizationRules = 'getDefaultProguardFile("proguard-android-optimize.txt")';

function withTalkToMeAndroidR8(config) {
  config = withGradleProperties(config, (mod) => {
    for (const key of [
      'android.enableMinifyInReleaseBuilds',
      'android.enableShrinkResourcesInReleaseBuilds',
      'android.r8.optimizedResourceShrinking',
    ]) {
      AndroidConfig.BuildProperties.updateAndroidBuildProperty(mod.modResults, key, 'true');
    }
    return mod;
  });

  return withAppBuildGradle(config, (mod) => {
    const { contents } = mod.modResults;
    if (contents.includes(defaultRules)) {
      mod.modResults.contents = contents.replace(defaultRules, optimizationRules);
    } else if (!contents.includes(optimizationRules)) {
      throw new Error('The Expo app Gradle template changed. Check the default R8 rules in withTalkToMeAndroidR8.');
    }
    return mod;
  });
}

module.exports = withTalkToMeAndroidR8;
