export function assert(condition, message = "断言失败") {
  if (!condition) {
    throw new Error(message);
  }
}

export function assertEqual(actual, expected, message = "值不相等") {
  if (!Object.is(actual, expected)) {
    throw new Error(`${message}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
  }
}

export function assertSetEqual(actual, expected, message = "集合不相等") {
  const actualValues = [...actual].sort();
  const expectedValues = [...expected].sort();
  assertEqual(actualValues.length, expectedValues.length, `${message}（数量）`);

  actualValues.forEach((value, index) => {
    assertEqual(value, expectedValues[index], `${message}（第 ${index + 1} 项）`);
  });
}

export function assertDeepEqual(actual, expected, message = "值不深度相等") {
  if (Object.is(actual, expected)) {
    return;
  }

  if (Array.isArray(actual) || Array.isArray(expected)) {
    assert(Array.isArray(actual) && Array.isArray(expected), message);
    assertEqual(actual.length, expected.length, `${message}（数组长度）`);
    actual.forEach((value, index) => {
      assertDeepEqual(value, expected[index], `${message}[${index}]`);
    });
    return;
  }

  const actualIsObject = actual !== null && typeof actual === "object";
  const expectedIsObject = expected !== null && typeof expected === "object";
  assert(actualIsObject && expectedIsObject, message);

  const actualKeys = Object.keys(actual).sort();
  const expectedKeys = Object.keys(expected).sort();
  assertSetEqual(actualKeys, expectedKeys, `${message}（对象字段）`);
  for (const key of actualKeys) {
    assertDeepEqual(actual[key], expected[key], `${message}.${key}`);
  }
}

function appendResult(container, name, error) {
  const item = document.createElement("li");
  const status = error ? "failed" : "passed";
  item.className = "test-result";
  item.dataset.status = status;

  const title = document.createElement("strong");
  title.textContent = `${error ? "失败" : "通过"}：${name}`;
  item.append(title);

  if (error) {
    const detail = document.createElement("pre");
    detail.className = "test-error";
    detail.textContent = error instanceof Error ? error.stack ?? error.message : String(error);
    item.append(detail);
  }

  container.append(item);
}

export async function runTests(tests) {
  const summary = document.querySelector("#test-summary");
  const results = document.querySelector("#test-results");
  assert(summary, "缺少测试汇总节点");
  assert(results, "缺少测试结果节点");

  results.replaceChildren();
  let passed = 0;

  for (const { name, run } of tests) {
    try {
      await run();
      passed += 1;
      appendResult(results, name);
    } catch (error) {
      appendResult(results, name, error);
    }
  }

  const failed = tests.length - passed;
  const status = failed === 0 ? "passed" : "failed";
  summary.dataset.status = status;
  summary.textContent = `${passed} 项通过，${failed} 项失败，共 ${tests.length} 项。`;
  document.documentElement.dataset.testStatus = status;
}
