/**
 * Lighthouse CI — mobile emulation (Lighthouse default) with enforced score thresholds and resource budgets.
 * Runs against the static build in dist/ (lhci serves it locally).
 */
module.exports = {
  ci: {
    collect: {
      staticDistDir: './dist',
      url: ['http://localhost/index.html'],
      numberOfRuns: 3,
      settings: {
        // Uses the mobile defaults (Moto G Power emulation + simulated slow 4G throttling).
        chromeFlags: '--headless=new --no-sandbox',
        skipAudits: ['uses-http2'],
      },
    },
    assert: {
      assertions: {
        // Immersive-everywhere build: performance is reported (warn) rather than gating — see README.
        'categories:performance': ['warn', { minScore: 0.6 }],
        'categories:accessibility': ['error', { minScore: 1 }],
        'categories:best-practices': ['error', { minScore: 1 }],
        'categories:seo': ['error', { minScore: 1 }],
        'largest-contentful-paint': ['warn', { maxNumericValue: 4000 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
        'total-blocking-time': ['warn', { maxNumericValue: 600 }],
        // Byte budgets (bytes, transfer size) — first load must stay well under 3 MB.
        'resource-summary:total:size': ['error', { maxNumericValue: 3_000_000 }],
        'resource-summary:script:size': ['error', { maxNumericValue: 600_000 }],
        'resource-summary:stylesheet:size': ['error', { maxNumericValue: 60_000 }],
        'resource-summary:image:size': ['error', { maxNumericValue: 300_000 }],
        'resource-summary:third-party:count': ['error', { maxNumericValue: 0 }],
      },
    },
    upload: { target: 'filesystem', outputDir: './.lighthouseci/reports' },
  },
};
