// Complète app.json avec ce qui dépend de l'environnement (identifiants qui ne sont pas des secrets,
// mais propres au compte Google Cloud de VérifMaPaie).
// EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID : identifiant OAuth iOS → schéma d'URL inversé exigé par Google Sign-In.
module.exports = ({ config }) => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const plugins = [...(config.plugins ?? [])];
  if (iosClientId) {
    const iosUrlScheme = `com.googleusercontent.apps.${iosClientId.replace(/\.apps\.googleusercontent\.com$/, '')}`;
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme }]);
  }
  // Sans identifiant : le module est quand même lié (Android n'a besoin de rien de plus), le bouton explique quoi configurer
  return { ...config, plugins };
};
