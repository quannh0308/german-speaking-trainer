import { Amplify } from 'aws-amplify';
import type { ResourcesConfig } from 'aws-amplify';

const authConfig: ResourcesConfig = {
  Auth: {
    Cognito: {
      userPoolId: import.meta.env.VITE_COGNITO_USER_POOL_ID ?? '',
      userPoolClientId: import.meta.env.VITE_COGNITO_CLIENT_ID ?? '',
    },
  },
};

/**
 * Configures AWS Amplify with Cognito authentication settings.
 * Call this once at app startup (e.g., in main.tsx) before using any auth features.
 *
 * Environment variables required:
 * - VITE_COGNITO_USER_POOL_ID: Cognito User Pool ID
 * - VITE_COGNITO_CLIENT_ID: Cognito App Client ID
 * - VITE_AWS_REGION: AWS region (defaults to 'eu-central-1')
 */
export function configureAuth(): void {
  Amplify.configure(authConfig);
}
