export function assert(value: boolean, message?: string) {
  if (!value) {
    throw new Error(message || "Assertion failed");
  }
}

export function assertEquals(actual: any, expected: any, message?: string) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(message || `Expected ${JSON.stringify(expected)} but got ${JSON.stringify(actual)}`);
  }
}

export function assertNotEquals(actual: any, expected: any, message?: string) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) {
    throw new Error(message || `Expected actual to be different from ${JSON.stringify(expected)}`);
  }
}

export function assertThrows(fn: () => void, message?: string) {
  let threw = false;
  try {
    fn();
  } catch (e) {
    threw = true;
  }
  if (!threw) {
    throw new Error(message || "Expected function to throw but it succeeded");
  }
}
