// Facebook SDK Type Declarations
declare global {
  interface Window {
    FB: {
      init(params: {
        appId: string;
        autoLogAppEvents: boolean;
        xfbml: boolean;
        version: string;
      }): void;
      
      login(
        callback: (response: {
          authResponse?: {
            accessToken: string;
            code?: string;
            expiresIn: number;
            signedRequest: string;
            userID: string;
          };
          status: string;
        }) => void,
        options?: {
          config_id?: string;
          response_type?: string;
          override_default_response_type?: boolean;
          extras?: {
            setup?: any;
            featureType?: string;
            sessionInfoVersion?: string;
          };
        }
      ): void;
    };
    
    fbAsyncInit?: () => void;
  }
}