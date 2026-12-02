const makeTrace = () => ({
  start: jest.fn(),
  stop: jest.fn(),
  putAttribute: jest.fn(),
  putMetric: jest.fn(),
  incrementMetric: jest.fn(),
  getAttribute: jest.fn(),
  getMetric: jest.fn(() => 0),
  getMetrics: jest.fn(() => ({})),
  removeMetric: jest.fn(),
});

const makeScreenTrace = () => ({
  start: jest.fn(),
  stop: jest.fn(),
});

const makeHttpMetric = () => ({
  start: jest.fn(),
  stop: jest.fn(),
  putAttribute: jest.fn(),
  removeAttribute: jest.fn(),
  getAttribute: jest.fn(),
  getAttributes: jest.fn(() => ({})),
  setHttpResponseCode: jest.fn(),
  setRequestPayloadSize: jest.fn(),
  setResponsePayloadSize: jest.fn(),
  setResponseContentType: jest.fn(),
});

const perfInstance = {
  app: {},
  instrumentationEnabled: true,
  dataCollectionEnabled: true,
  isPerformanceCollectionEnabled: true,
};

module.exports = {
  SDK_VERSION: '27.1.0',
  getPerformance: jest.fn(() => perfInstance),
  initializePerformance: jest.fn(() => perfInstance),
  trace: jest.fn(() => makeTrace()),
  httpMetric: jest.fn(() => makeHttpMetric()),
  newScreenTrace: jest.fn(() => makeScreenTrace()),
  startScreenTrace: jest.fn(() => makeScreenTrace()),
  default: () => perfInstance,
};
