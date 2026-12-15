export const DEFAULT_CONFIG_ID = "Ov23liVz4WKWuLU3AJPc";

export const SCOPES = "repo";

export function getClientId(){
  return process.env.PUSHLANE_GITHUB_CLIENT_ID || DEFAULT_CONFIG_ID;

}
