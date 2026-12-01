let enabled = false;

export function setTestModeEnabled(value: boolean) {
  enabled = value;
}

export function isTestModeEnabled() {
  return enabled;
}

/** Resolves immediately in test mode so the workflow can be clicked through. */
export function generationDelay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, enabled ? 0 : ms);
  });
}
