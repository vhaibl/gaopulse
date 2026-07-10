/**
 * Exhaustive Header Navigation Flow Test
 * Tests complete user journey from login to Orchestration and back
 */

const puppeteer = require('puppeteer');

async function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function testHeaderNavigation() {
  console.log('🚀 Starting exhaustive Header navigation test...\n');

  const browser = await puppeteer.launch({
    headless: false,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1920,1080']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });

  const results = {
    login_flow: 'not_tested',
    header_appears: false,
    navigation_links: {
      projects: 'not_tested',
      orchestration: 'not_tested',
      logo: 'not_tested'
    },
    active_states: 'not_tested',
    user_info_displays: false,
    logout_works: false,
    console_errors: [],
    overall_ux: 'not_evaluated'
  };

  // Capture console errors
  page.on('console', msg => {
    if (msg.type() === 'error') {
      results.console_errors.push(msg.text());
    }
  });

  page.on('pageerror', error => {
    results.console_errors.push(`Page error: ${error.message}`);
  });

  try {
    // Test 1: Navigate to login page
    console.log('📍 Test 1: Navigate to http://localhost:3003/login');
    await page.goto('http://localhost:3003/login', { waitUntil: 'networkidle2' });
    await delay(1000);

    console.log('✅ Login page loaded');
    await page.screenshot({ path: '/tmp/01-login-page.png' });

    // Test 2: Login with demo credentials
    console.log('\n📍 Test 2: Login with demo@gaopulse.com / demo123456');

    await page.waitForSelector('input[name="email"]', { timeout: 5000 });
    await page.type('input[name="email"]', 'demo@gaopulse.com');
    await page.type('input[name="password"]', 'demo123456');

    await page.screenshot({ path: '/tmp/02-credentials-entered.png' });

    // Click sign in button
    await page.click('button[type="submit"]');
    console.log('🔄 Submitting login...');

    // Test 3: Verify redirect to /projects
    console.log('\n📍 Test 3: Verify redirect to /projects');
    await page.waitForNavigation({ timeout: 10000, waitUntil: 'networkidle2' });

    const currentUrl = page.url();
    if (currentUrl.includes('/projects')) {
      console.log('✅ Successfully redirected to /projects');
      results.login_flow = 'working';
    } else {
      console.log(`❌ Unexpected URL: ${currentUrl}`);
      results.login_flow = 'broken';
      throw new Error('Login did not redirect to /projects');
    }

    await delay(2000);
    await page.screenshot({ path: '/tmp/03-projects-page.png' });

    // Test 4: Verify Header appears
    console.log('\n📍 Test 4: Verify Header component appears');

    const headerExists = await page.$('.header');
    if (headerExists) {
      console.log('✅ Header component found');
      results.header_appears = true;

      // Check header structure
      const logoExists = await page.$('.header__logo');
      const navExists = await page.$('.header__nav');
      const userEmailExists = await page.$('.header__user-email');
      const logoutBtnExists = await page.$('.header__logout-btn');

      console.log(`  - Logo: ${logoExists ? '✅' : '❌'}`);
      console.log(`  - Navigation: ${navExists ? '✅' : '❌'}`);
      console.log(`  - User email: ${userEmailExists ? '✅' : '❌'}`);
      console.log(`  - Logout button: ${logoutBtnExists ? '✅' : '❌'}`);

      // Test 5: Verify user email displays
      if (userEmailExists) {
        const userEmail = await page.$eval('.header__user-email', el => el.textContent);
        console.log(`\n📍 Test 5: User email displays: "${userEmail}"`);
        if (userEmail.includes('demo@gaopulse.com')) {
          console.log('✅ User email correctly displays demo@gaopulse.com');
          results.user_info_displays = true;
        } else {
          console.log(`⚠️ User email unexpected: ${userEmail}`);
        }
      }

      // Test 6: Check active state on Projects link
      console.log('\n📍 Test 6: Check active state on Projects link');
      const projectsLink = await page.$('.header__nav-link[href="/projects"]');
      const projectsLinkClasses = await page.$eval('.header__nav-link[href="/projects"]', el => el.className);

      if (projectsLinkClasses.includes('header__nav-link--active')) {
        console.log('✅ Projects link has active state');
        results.active_states = 'correct';
      } else {
        console.log(`⚠️ Projects link classes: ${projectsLinkClasses}`);
        results.active_states = 'incorrect';
      }

      await page.screenshot({ path: '/tmp/04-header-projects-active.png' });

    } else {
      console.log('❌ Header component NOT found');
      results.header_appears = false;
      throw new Error('Header component missing');
    }

    // Test 7: Click Orchestration link
    console.log('\n📍 Test 7: Click "Orchestration" link');

    const orchestrationLink = await page.$('.header__nav-link[href="/orchestration"]');
    if (orchestrationLink) {
      await orchestrationLink.click();
      console.log('🔄 Navigating to Orchestration...');

      await page.waitForNavigation({ timeout: 10000, waitUntil: 'networkidle2' });
      await delay(2000);

      const currentUrl = page.url();
      if (currentUrl.includes('/orchestration')) {
        console.log('✅ Successfully navigated to /orchestration');
        results.navigation_links.orchestration = 'working';
      } else {
        console.log(`❌ Unexpected URL: ${currentUrl}`);
        results.navigation_links.orchestration = 'broken';
      }

      await page.screenshot({ path: '/tmp/05-orchestration-page.png' });

      // Test 8: Verify Orchestration is now active
      console.log('\n📍 Test 8: Verify Orchestration link has active state');
      const orchestrationLinkClasses = await page.$eval('.header__nav-link[href="/orchestration"]', el => el.className);

      if (orchestrationLinkClasses.includes('header__nav-link--active')) {
        console.log('✅ Orchestration link has active state');
      } else {
        console.log(`⚠️ Orchestration link classes: ${orchestrationLinkClasses}`);
        results.active_states = 'incorrect';
      }

      // Check Projects link is NOT active
      const projectsLinkClasses = await page.$eval('.header__nav-link[href="/projects"]', el => el.className);
      if (!projectsLinkClasses.includes('header__nav-link--active')) {
        console.log('✅ Projects link is no longer active');
      } else {
        console.log('⚠️ Projects link still has active state');
        results.active_states = 'incorrect';
      }

      await page.screenshot({ path: '/tmp/06-header-orchestration-active.png' });

      // Test 9: Verify Orchestration Dashboard loads
      console.log('\n📍 Test 9: Verify Orchestration Dashboard loads correctly');

      const dashboardTitle = await page.$('h1');
      if (dashboardTitle) {
        const titleText = await page.$eval('h1', el => el.textContent);
        console.log(`  Dashboard title: "${titleText}"`);

        if (titleText.includes('Agent Monitor Dashboard')) {
          console.log('✅ Orchestration Dashboard loaded correctly');
        } else {
          console.log('⚠️ Unexpected dashboard title');
        }
      }

      // Check for Spawn Agent button
      const spawnButton = await page.$('.spawn-agent-button');
      if (spawnButton) {
        console.log('✅ Spawn Agent button found');
      } else {
        console.log('⚠️ Spawn Agent button not found');
      }

    } else {
      console.log('❌ Orchestration link NOT found');
      results.navigation_links.orchestration = 'broken';
    }

    // Test 10: Click Projects link in Header
    console.log('\n📍 Test 10: Click "Projects" link in Header');

    const projectsLink = await page.$('.header__nav-link[href="/projects"]');
    if (projectsLink) {
      await projectsLink.click();
      console.log('🔄 Navigating back to Projects...');

      await page.waitForNavigation({ timeout: 10000, waitUntil: 'networkidle2' });
      await delay(2000);

      const currentUrl = page.url();
      if (currentUrl.includes('/projects')) {
        console.log('✅ Successfully navigated back to /projects');
        results.navigation_links.projects = 'working';
      } else {
        console.log(`❌ Unexpected URL: ${currentUrl}`);
        results.navigation_links.projects = 'broken';
      }

      await page.screenshot({ path: '/tmp/07-back-to-projects.png' });

      // Verify active state switched back
      const projectsLinkClasses = await page.$eval('.header__nav-link[href="/projects"]', el => el.className);
      if (projectsLinkClasses.includes('header__nav-link--active')) {
        console.log('✅ Projects link active state restored');
      } else {
        console.log('⚠️ Projects link active state not restored');
        results.active_states = 'incorrect';
      }

    } else {
      console.log('❌ Projects link NOT found');
      results.navigation_links.projects = 'broken';
    }

    // Test 11: Click logo - verify returns to /projects
    console.log('\n📍 Test 11: Click logo - verify returns to /projects');

    // First go to orchestration
    await page.click('.header__nav-link[href="/orchestration"]');
    await page.waitForNavigation({ timeout: 10000, waitUntil: 'networkidle2' });
    await delay(1000);

    // Then click logo
    const logo = await page.$('.header__logo');
    if (logo) {
      await logo.click();
      console.log('🔄 Clicking logo...');

      await page.waitForNavigation({ timeout: 10000, waitUntil: 'networkidle2' });
      await delay(2000);

      const currentUrl = page.url();
      if (currentUrl.includes('/projects')) {
        console.log('✅ Logo click navigated to /projects');
        results.navigation_links.logo = 'working';
      } else {
        console.log(`❌ Unexpected URL after logo click: ${currentUrl}`);
        results.navigation_links.logo = 'broken';
      }

      await page.screenshot({ path: '/tmp/08-logo-clicked.png' });

    } else {
      console.log('❌ Logo NOT found');
      results.navigation_links.logo = 'broken';
    }

    // Test 12: Test logout functionality
    console.log('\n📍 Test 12: Test logout functionality');

    const logoutButton = await page.$('.header__logout-btn');
    if (logoutButton) {
      await logoutButton.click();
      console.log('🔄 Clicking logout...');

      await page.waitForNavigation({ timeout: 10000, waitUntil: 'networkidle2' });
      await delay(2000);

      const currentUrl = page.url();
      if (currentUrl.includes('/login')) {
        console.log('✅ Logout successful - redirected to /login');
        results.logout_works = true;

        // Verify header is NOT visible on login page
        const headerExists = await page.$('.header');
        if (!headerExists) {
          console.log('✅ Header correctly hidden on login page');
        } else {
          console.log('⚠️ Header still visible on login page (should be hidden)');
        }
      } else {
        console.log(`❌ Unexpected URL after logout: ${currentUrl}`);
        results.logout_works = false;
      }

      await page.screenshot({ path: '/tmp/09-logged-out.png' });

    } else {
      console.log('❌ Logout button NOT found');
      results.logout_works = false;
    }

    // Evaluate overall UX
    if (results.login_flow === 'working' &&
        results.header_appears &&
        results.navigation_links.projects === 'working' &&
        results.navigation_links.orchestration === 'working' &&
        results.navigation_links.logo === 'working' &&
        results.active_states === 'correct' &&
        results.user_info_displays &&
        results.logout_works &&
        results.console_errors.length === 0) {
      results.overall_ux = 'excellent';
    } else if (results.login_flow === 'working' &&
               results.header_appears &&
               results.navigation_links.projects === 'working' &&
               results.navigation_links.orchestration === 'working') {
      results.overall_ux = 'good';
    } else {
      results.overall_ux = 'needs_work';
    }

  } catch (error) {
    console.error('\n❌ Test failed with error:', error.message);
    results.console_errors.push(`Test error: ${error.message}`);
    results.overall_ux = 'needs_work';
  }

  await browser.close();

  // Print final results
  console.log('\n' + '='.repeat(60));
  console.log('📊 FINAL TEST RESULTS');
  console.log('='.repeat(60));
  console.log(JSON.stringify(results, null, 2));
  console.log('='.repeat(60));

  return results;
}

// Run the test
testHeaderNavigation()
  .then(results => {
    console.log('\n✅ Test suite completed');
    process.exit(results.overall_ux === 'needs_work' ? 1 : 0);
  })
  .catch(error => {
    console.error('\n❌ Test suite failed:', error);
    process.exit(1);
  });
