// Production environment configuration.
// This file is swapped for environment.development.ts in dev builds via the
// "development" fileReplacements configuration in angular.json.
export const environment = {
  production: true,
  // Relative URL: the production UI is served by nginx on the same origin as the API
  // (nginx proxies /api/ to the backend), so no host name is hardcoded here.
  apiBaseUrl: '/api/v1'
};
