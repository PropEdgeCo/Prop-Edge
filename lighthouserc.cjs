module.exports = {
  ci: {
    collect: {
      url: ["http://127.0.0.1:8198/"],
      numberOfRuns: 3,
      settings: {
        onlyCategories: ["performance","accessibility"],
        chromeFlags: "--headless --disable-dev-shm-usage --no-sandbox",
        blockedUrlPatterns: ["https://*"],
      },
    },
    assert: {
      assertions: {
        "categories:performance": ["error", {minScore: 0.80, aggregationMethod: "median"}],
        "largest-contentful-paint": ["error", {maxNumericValue: 4000, aggregationMethod: "median"}],
        "cumulative-layout-shift": ["error", {maxNumericValue: 0.1, aggregationMethod: "median"}],
        "total-blocking-time": ["error", {maxNumericValue: 600, aggregationMethod: "median"}],
      },
    },
  },
};
