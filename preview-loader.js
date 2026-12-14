/* Charge les données d'exemple uniquement en mode aperçu (Firebase non configuré).
   En production, source-data.js n'est pas déployé : aucune donnée personnelle n'est publique. */
(function () {
  var c = window.FIREBASE_CONFIG || {};
  if (!c.apiKey || c.apiKey === 'VOTRE_API_KEY') document.write('<script src="source-data.js"><\/script>');
})();
