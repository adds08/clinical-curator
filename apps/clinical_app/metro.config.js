// Metro configuration: reference-flow fixtures are stripped from production
// bundles. Only an explicit EXPO_PUBLIC_REFERENCE_FLOWS=1 fixture build can
// resolve `@/reference/*`; otherwise the resolver returns an empty module.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const fixtureEnabled = process.env.EXPO_PUBLIC_REFERENCE_FLOWS === '1';

if (!fixtureEnabled) {
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    const isReferenceModule =
      moduleName === '@/reference' ||
      moduleName.startsWith('@/reference/') ||
      moduleName.startsWith('./reference/') ||
      moduleName.startsWith('../reference/');
    if (isReferenceModule) {
      return { type: 'empty' };
    }
    return context.resolveRequest(context, moduleName, platform);
  };
}

module.exports = config;
