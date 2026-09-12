type InitialAuthState = {
  clientAvailable: boolean;
  configurationError: string | null;
  isStaticWebRendering: boolean;
};

export function shouldInitiallyRestoreSession({
  clientAvailable,
  configurationError,
  isStaticWebRendering,
}: InitialAuthState) {
  if (configurationError) return false;
  return clientAvailable || isStaticWebRendering;
}
