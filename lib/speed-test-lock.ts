let speedTestRunning = false;

export async function withSpeedTestLock<T>(task: () => Promise<T>) {
  if (speedTestRunning) {
    return {
      acquired: false as const,
    };
  }

  speedTestRunning = true;

  try {
    return {
      acquired: true as const,
      result: await task(),
    };
  } finally {
    speedTestRunning = false;
  }
}
