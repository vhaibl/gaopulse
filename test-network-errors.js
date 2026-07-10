/**
 * Network Error Investigation
 * Captures and analyzes 404 errors during navigation
 */

const puppeteer = require('puppeteer');

async function investigateNetworkErrors() {
  console.log('🔍 Investigating network 404 errors...\n');

  const browser = await puppeteer.launch({
    headless: false,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1920,1080']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  const failedRequests = [];

  // Track failed requests
  page.on('requestfailed', request => {
    failedRequests.push({
      url: request.url(),
      method: request.method(),
      failure: request.failure()
    });
  });

  // Track responses
  page.on('response', response => {
    if (response.status() >= 400) {
      failedRequests.push({
        url: response.url(),
        method: response.request().method(),
        status: response.status(),
        statusText: response.statusText()
      });
    }
  });

  try {
    // Navigate to login
    console.log('📍 Navigating to login page...');
    await page.goto('http://localhost:3003/login', { waitUntil: 'networkidle2' });
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Login
    console.log('📍 Logging in...');
    await page.waitForSelector('input[name="email"]');
    await page.type('input[name="email"]', 'demo@gaopulse.com');
    await page.type('input[name="password"]', 'demo123456');
    await page.click('button[type="submit"]');
    await page.waitForNavigation({ waitUntil: 'networkidle2' });
    await new Promise(resolve => setTimeout(resolve, 2000));

    console.log('📍 On projects page...');

    // Navigate to orchestration
    console.log('📍 Navigating to orchestration...');
    await page.click('.header__nav-link[href="/orchestration"]');
    await page.waitForNavigation({ waitUntil: 'networkidle2' });
    await new Promise(resolve => setTimeout(resolve, 2000));

    console.log('📍 On orchestration page...');

  } catch (error) {
    console.error('Error:', error.message);
  }

  await browser.close();

  // Report failed requests
  console.log('\n' + '='.repeat(60));
  console.log('📊 FAILED NETWORK REQUESTS');
  console.log('='.repeat(60));

  if (failedRequests.length === 0) {
    console.log('✅ No failed requests detected');
  } else {
    failedRequests.forEach((req, index) => {
      console.log(`\n${index + 1}. ${req.method} ${req.url}`);
      if (req.status) {
        console.log(`   Status: ${req.status} ${req.statusText}`);
      }
      if (req.failure) {
        console.log(`   Failure: ${req.failure.errorText}`);
      }
    });
  }

  console.log('\n' + '='.repeat(60));
}

investigateNetworkErrors()
  .then(() => {
    console.log('\n✅ Investigation complete');
    process.exit(0);
  })
  .catch(error => {
    console.error('\n❌ Investigation failed:', error);
    process.exit(1);
  });
